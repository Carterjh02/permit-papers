import { NextResponse } from "next/server";
import {COMPANY_DOCUMENT_BASE_FEE} from "@/lib/legal/constants";
import { createHash, randomUUID } from "node:crypto";
import { requirePrivateCompanyStorage } from "@/lib/documents/privateStorage";
import { prisma } from "@/lib/prisma";
import { supabaseServer } from "@/lib/supabaseServer";
import { documentActor, canAccess, RequestError } from "@/lib/documents/requestAuth";
import { canonicalData, canonicalKeys, type DocumentValue } from "@/lib/documents/canonicalData";
import { inspectWorkbook, validateMappings, XLSX_MIME, MAX_DOCUMENT_SIZE, loadWorkbook, type DocumentMapping } from "@/lib/documents/excel";
import { readPdfFields, downloadTemplate, templateWhere } from "@/lib/documents/templateStorage";
import { generateDocument } from "@/lib/documents/generateDocument";
import { documentApprovalBlockers } from "@/lib/documents/approval";
import { companyTemplateAllowed, eligibilityInclude } from "@/lib/documents/documentAccess";
import type { CompanyDocumentRequest, Prisma } from "@prisma/client";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = {params: Promise<{id: string}>};
const terminal = new Set(["APPROVED", "CANCELLED", "REJECTED"]);
const keys = new Set(canonicalKeys);
function fail(error: unknown) {
  console.error("Document request operation", error);
  return NextResponse.json({error: error instanceof Error ? error.message : "Document request failed."}, {status: error instanceof RequestError ? error.status : 500});
}
function hash(row: CompanyDocumentRequest) {
  return createHash("sha256").update(JSON.stringify([row.sourcePath, row.mappings])).digest("hex");
}
async function getRequest(context: Context) {
  const actor = await documentActor();
  const {id} = await context.params;
  const row = await prisma.companyDocumentRequest.findUnique({where: {id}, include: {company: true}});
  if (!row || !canAccess(actor, row.companyId) || (actor.role !== "master" && row.origin === "MASTER" && row.status !== "APPROVED")) throw new RequestError("Document request not found.", 404);
  return {actor, row};
}
async function signed(path: string, filename: string) {
  await requirePrivateCompanyStorage();
  const {data, error} = await supabaseServer.storage.from("companies").createSignedUrl(path, 300, {download: filename});
  if (error || !data) throw new RequestError("File could not be downloaded.");
  return data.signedUrl;
}
function fileName(name: string, format: string) { return (name.replace(/\.(pdf|xlsx)$/i, "").replace(/[^a-zA-Z0-9._ -]/g, "_").trim().slice(0,140) || "document") + "." + format.toLowerCase(); }
async function validatePdf(bytes: Buffer, input: unknown): Promise<DocumentMapping[]> {
  const fields = new Set(await readPdfFields(bytes));
  if (!Array.isArray(input) || input.length > 1000) throw new RequestError("Invalid PDF mappings.");
  const seen = new Set<string>();
  return input.map(row => {
    if (!row || row.targetType !== "pdfField" || typeof row.field !== "string" || !fields.has(row.field) || !keys.has(row.canonicalKey) || seen.has(row.field)) throw new RequestError("Invalid or duplicate PDF field mapping.");
    seen.add(row.field);
    return {targetType: "pdfField", field: row.field, canonicalKey: row.canonicalKey};
  });
}
async function validate(row: CompanyDocumentRequest, bytes: Buffer, mappings: unknown) {
  return row.documentFormat === "XLSX" ? validateMappings(bytes, mappings) : validatePdf(bytes, mappings);
}
// Optimistic concurrency guard: concurrent edits, tests and approvals cannot overwrite each other.
async function update(row: CompanyDocumentRequest, data: Prisma.CompanyDocumentRequestUpdateManyMutationInput) {
  const result = await prisma.companyDocumentRequest.updateMany({where: {id: row.id, updatedAt: row.updatedAt, status: {notIn: [...terminal]}}, data});
  if (result.count !== 1) throw new RequestError("Request changed. Reload and retry.", 409);
}
export async function GET(req: Request, context: Context) {
  try {
    const {actor, row} = await getRequest(context);
    const mode = new URL(req.url).searchParams.get("mode");
    if (mode === "original") {
      if (actor.role === "user") throw new RequestError("Administrator access required.", 403);
      return NextResponse.json({url: await signed(`${row.companyId}/document-requests/${row.id}/original.${row.documentFormat.toLowerCase()}`, row.originalName)});
    }
    if (mode === "candidate") {
      if (actor.role !== "master") throw new RequestError("Master access required.", 403);
      return NextResponse.json({url: await signed(row.sourcePath, fileName(row.name, row.documentFormat))});
    }
    if (mode === "test") {
      if (actor.role !== "master" || !row.testPath || row.testedHash !== hash(row)) throw new RequestError("No current test output.", 404);
      return NextResponse.json({url: await signed(row.testPath, "test-" + fileName(row.name, row.documentFormat))});
    }
    if (actor.role !== "master") return NextResponse.json({id: row.id, status: row.status, reviewNote: row.reviewNote});
    await requirePrivateCompanyStorage();
    const bytes = await downloadTemplate("companies", row.sourcePath);
    const inspection = row.documentFormat === "XLSX" ? {worksheets: await inspectWorkbook(bytes), fields: []} : {worksheets: [], fields: await readPdfFields(bytes)};
    const jobs = await prisma.job.findMany({where: {companyId: row.companyId}, orderBy: {createdAt: "desc"}, take: 100, select: {id: true, jobNumber: true, customerName: true}});
    const {company, ...record} = row;
    return NextResponse.json({request: {...record, company: {name: company.name}}, ...inspection, keys: canonicalKeys, jobs, tested: Boolean(row.testPath && row.testedHash === hash(row))});
  } catch (error) { return fail(error); }
}
export async function PATCH(req: Request, context: Context) {
  try {
    const {actor, row} = await getRequest(context);
    const body = await req.json();
    if (terminal.has(row.status)) throw new RequestError("This request is closed.", 409);
    if (body.action === "cancel" && (actor.role === "admin" || actor.role === "master")) {
      await update(row, {status: "CANCELLED"}); return NextResponse.json({ok: true});
    }
    if (body.action === "information" && actor.role === "admin" && row.status === "AWAITING_INFORMATION") {
      const note = String(body.instructions ?? "").trim();
      if (!note || note.length > 8000) throw new RequestError("Enter the requested information.");
      await update(row, {instructions: (row.instructions + "\nAdditional information: " + note).slice(-8000), status: "SUBMITTED"}); return NextResponse.json({ok: true});
    }
    if(body.action==="acceptQuote"&&actor.role==="admin"&&row.origin==="COMPANY"){
      if(row.fee===null||Number(row.fee)!==Number(body.fee)||row.paymentStatus!=="UNPAID")throw new RequestError("Quote has changed or is not payable. Refresh the request.",409);
      await update(row,{quoteAcceptedFee:row.fee,quoteAcceptedAt:new Date(),quoteAcceptedById:actor.id});
      return NextResponse.json({ok:true});
    }
    if (actor.role !== "master") throw new RequestError("Master access required.", 403);
    if (body.action === "review") {
      const status = String(body.status);
      if (!["SUBMITTED", "UNDER_REVIEW", "AWAITING_INFORMATION", "MAPPING", "READY_FOR_TESTING", "REJECTED"].includes(status)) throw new RequestError("Invalid review status.");
      const paymentStatus = String(body.paymentStatus);
      if (!["UNPAID", "PAID", "WAIVED"].includes(paymentStatus)) throw new RequestError("Invalid payment status.");
      const fee = body.fee === null || body.fee === "" ? null : Number(body.fee);
      if (fee !== null && (!Number.isFinite(fee) || fee < 0 || fee > 99999999.99 || Math.abs(fee * 100 - Math.round(fee * 100)) > 0.00001)) throw new RequestError("Invalid mapping fee.");
      const reviewNote = String(body.reviewNote ?? "").trim().slice(0,8000);
      if (["REJECTED", "AWAITING_INFORMATION"].includes(status) && !reviewNote) throw new RequestError("Provide an explanation.");
      const changed=fee!==null?Number(row.fee)!==fee:row.fee!==null;
      if(row.origin==="COMPANY"&&paymentStatus==="PAID"&&fee!==null&&fee>COMPANY_DOCUMENT_BASE_FEE&&(!row.quoteAcceptedAt||Number(row.quoteAcceptedFee)!==fee))throw new RequestError("The company administrator must accept the exact additional-cost quote before recording payment.");
      await update(row, {status, paymentStatus, fee, reviewNote,...(changed?{quoteAcceptedAt:null,quoteAcceptedFee:null,quoteAcceptedById:null}:{})});
    } else if (body.action === "map") {
      const mappings = await validate(row, await downloadTemplate("companies", row.sourcePath), body.mappings);
      const mappingSignature = (items: DocumentMapping[]) => JSON.stringify(items.map(m => m.targetType === "cell"
        ? JSON.stringify(["cell", m.worksheet, m.cell, m.canonicalKey])
        : JSON.stringify(["pdfField", m.field, m.canonicalKey])).sort());
      const previous = Array.isArray(row.mappings) ? row.mappings as unknown as DocumentMapping[] : [];
      if (mappingSignature(mappings) !== mappingSignature(previous)) {
        await update(row, {mappings: mappings as unknown as Prisma.InputJsonValue, status: row.status === "AWAITING_INFORMATION" ? row.status : "READY_FOR_TESTING", testedHash: null, testPath: null});
      }
    } else if (body.action === "test") {
      const bytes = await downloadTemplate("companies", row.sourcePath);
      const mappings = await validate(row, bytes, row.mappings);
      if (row.documentFormat === "PDF" && !mappings.length && !(await readPdfFields(bytes)).some(field=>keys.has(field.trim().toLowerCase())||keys.has(field.trim().toLowerCase().replace(/#?\d+$/, "")))) throw new RequestError("Map at least one supported PDF field or prepare canonical form fields before testing.");
      let values: Record<string, DocumentValue> = Object.fromEntries(canonicalKeys.map(key => [key, key.includes("price") ? 1234.56 : key === "year_built" ? 1998 : key === "job_number" ? 1001 : key.includes("zip") ? "01234" : `Sample ${key.replace(/_/g, " ")}`]));
      if (body.jobId) {
        const job = await prisma.job.findFirst({where: {id: String(body.jobId), companyId: row.companyId}});
        if (!job) throw new RequestError("Test job does not belong to this company.");
        values = canonicalData(job, row.company);
      }
      const output = await generateDocument({format: row.documentFormat, source: bytes, mappings, values});
      const path = `${row.companyId}/document-requests/${row.id}/tests/${randomUUID()}.${row.documentFormat.toLowerCase()}`;
      await requirePrivateCompanyStorage();
      const storage = supabaseServer.storage.from("companies");
      const {error} = await storage.upload(path, output, {upsert: false, contentType: row.documentFormat === "XLSX" ? XLSX_MIME : "application/pdf"});
      if (error) throw new RequestError("Test storage failed: " + error.message);
      try { await update(row, {testedHash: hash(row), testPath: path, status: row.status === "AWAITING_INFORMATION" ? row.status : "READY_FOR_TESTING"}); } catch (error) { await storage.remove([path]); throw error; }
      return NextResponse.json({ok: true, url: await signed(path, "test-" + fileName(row.name, row.documentFormat))});
    } else if (body.action === "approve") {
      const blockers = documentApprovalBlockers({status: row.status, paymentStatus: row.paymentStatus, tested: Boolean(row.testPath && row.testedHash === hash(row))});
      if (blockers.length) throw new RequestError(blockers.join(" "));
      const bytes = await downloadTemplate("companies", row.sourcePath);
      const mappings = await validate(row, bytes, row.mappings);
      const templateId = randomUUID();
      const filename = fileName(row.name, row.documentFormat);
      const folder = `${row.company.companyCode}/documents`;
      const extension = "." + row.documentFormat.toLowerCase();
      const stem = filename.slice(0, -extension.length);
      await requirePrivateCompanyStorage();
      const storage = supabaseServer.storage.from("companies");
      const contentType = row.documentFormat === "XLSX" ? XLSX_MIME : "application/pdf";
      // Keep every approved version immutable. Use a simple numbered filename
      // only when an existing object or historical template already claims the name.
      let path = "";
      for (let attempt = 1; attempt <= 21; attempt++) {
        const suffix = attempt === 1 ? "" : attempt === 21 ? `-${templateId}` : `-${attempt}`;
        const candidate = `${folder}/${stem}${suffix}${extension}`;
        if (await prisma.formTemplate.findFirst({where: templateWhere("companies", candidate), select: {id: true}})) continue;
        const result = await storage.upload(candidate, bytes, {upsert: false, contentType});
        if (!result.error) { path = candidate; break; }
        if (/already exists|duplicate|conflict|409/i.test(`${result.error.message} ${"statusCode" in result.error ? result.error.statusCode : ""}`)) continue;
        throw new RequestError("Approval storage failed: " + result.error.message);
      }
      if (!path) throw new RequestError("Could not reserve a unique approval filename. Retry approval.", 409);
      try {
        const fields = row.documentFormat === "PDF" ? await readPdfFields(bytes) : [];
        await prisma.$transaction(async tx => {
          await tx.$queryRaw`SELECT "id" FROM "CompanyDocumentRequest" WHERE "id" = ${row.id} FOR UPDATE`;
          const fresh = await tx.companyDocumentRequest.findUniqueOrThrow({where: {id: row.id}});
          if (fresh.updatedAt.getTime() !== row.updatedAt.getTime() || terminal.has(fresh.status)) throw new RequestError("Request changed; reload.", 409);
          let versionNumber = 1;
          if (row.revisionOfId) {
            await tx.$queryRaw`SELECT "id" FROM "FormTemplate" WHERE "id" = ${row.revisionOfId} FOR UPDATE`;
            const old = await tx.formTemplate.findUnique({where: {id: row.revisionOfId}, include: eligibilityInclude(row.companyId)});
            if (!old || !companyTemplateAllowed(old, row.company, (old.storagePath ?? old.path).replace(/^companies\//, ""))) throw new RequestError("The previous version is no longer active.");
            versionNumber = old.versionNumber + 1;
            await tx.formTemplate.update({where: {id: old.id}, data: {approvalStatus: "ARCHIVED", companyOwnerId: row.companyId, companyCode: row.company.companyCode}});
          }
          await tx.formTemplate.create({data: {id: templateId, name: fileName(row.name, row.documentFormat), description: row.description, fieldNames: fields, path, storagePath: path, formType: "company", companyCode: row.company.companyCode, companyOwnerId: row.companyId, documentFormat: row.documentFormat, approvalStatus: "APPROVED", versionNumber, supersedesTemplateId: row.revisionOfId, approvedAt: new Date(), approvedById: actor.id, ...(row.documentFormat === "XLSX" ? {excelMappings: mappings as unknown as Prisma.InputJsonValue} : {mappings: {create: mappings.flatMap(m => m.targetType === "pdfField" ? [{pdfFieldName: m.field, mappedTo: m.canonicalKey}] : [])}})}});
          await tx.companyDocumentRequest.update({where: {id: row.id}, data: {status: "APPROVED", approvedTemplateId: templateId}});
        });
      } catch (error) { await storage.remove([path]); throw error; }
    } else throw new RequestError("Unsupported action.");
    return NextResponse.json({ok: true});
  } catch (error) { return fail(error); }
}
export async function PUT(req: Request, context: Context) {
  // External preparation: keep the original source immutable, upload another candidate,
  // invalidate mappings/tests and retain the same request ID.
  try {
    const {actor, row} = await getRequest(context);
    if (actor.role !== "master" || terminal.has(row.status)) throw new RequestError("Master access required for open requests.", 403);
    const file = (await req.formData()).get("file");
    if (!(file instanceof File) || !file.size || file.size > MAX_DOCUMENT_SIZE || !file.name.toLowerCase().endsWith("." + row.documentFormat.toLowerCase())) throw new RequestError("Choose a valid replacement of the same format, under 4 MB.");
    const bytes = Buffer.from(await file.arrayBuffer());
    if (row.documentFormat === "XLSX") await loadWorkbook(bytes); else await readPdfFields(bytes);
    const path = `${row.companyId}/document-requests/${row.id}/revisions/${randomUUID()}.${row.documentFormat.toLowerCase()}`;
    await requirePrivateCompanyStorage();
    const storage = supabaseServer.storage.from("companies");
    const {error} = await storage.upload(path, bytes, {upsert: false, contentType: row.documentFormat === "PDF" ? "application/pdf" : XLSX_MIME});
    if (error) throw new RequestError(error.message);
    try { await update(row, {sourcePath: path, mappings: [], testedHash: null, testPath: null, status: row.status === "AWAITING_INFORMATION" ? row.status : "MAPPING"}); } catch (error) { await storage.remove([path]); throw error; }
    return NextResponse.json({ok: true});
  } catch (error) { return fail(error); }
}
