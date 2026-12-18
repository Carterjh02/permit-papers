import { NextResponse } from "next/server";
import {COMPANY_DOCUMENT_BASE_FEE} from "@/lib/legal/constants";
import {consumeLimit} from "@/lib/security/throttle";
import { randomUUID } from "node:crypto";
import { requirePrivateCompanyStorage } from "@/lib/documents/privateStorage";
import { prisma } from "@/lib/prisma";
import { supabaseServer } from "@/lib/supabaseServer";
import { documentActor, RequestError } from "@/lib/documents/requestAuth";
import { loadWorkbook, MAX_DOCUMENT_SIZE, XLSX_MIME } from "@/lib/documents/excel";
import { readPdfFields } from "@/lib/documents/templateStorage";
import { companyTemplateAllowed, eligibilityInclude } from "@/lib/documents/documentAccess";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
function errorResponse(error: unknown) {
  console.error("Company document request", error);
  return NextResponse.json({error: error instanceof RequestError ? error.message : "Unable to process document request."}, {status: error instanceof RequestError ? error.status : 500});
}
export async function GET(req: Request) {
  try {
    const actor = await documentActor();
    const query = new URL(req.url).searchParams;
    const code = actor.role === "master" ? query.get("companyCode") : null;
    const byCode = code ? await prisma.company.findUnique({where: {companyCode: code}, select: {id: true}}) : null;
    if (code && !byCode) throw new RequestError("Company not found.", 404);
    const requested = query.get("companyId") || byCode?.id;
    const companyId = actor.role === "master" ? requested || undefined : actor.companyId;
    if (actor.role !== "master" && !companyId) throw new RequestError("No company assigned.", 403);
    const requests = await prisma.companyDocumentRequest.findMany({where: {...(companyId ? {companyId} : {}), ...(actor.role !== "master" ? {OR: [{origin: "COMPANY"}, {status: "APPROVED"}]} : {})}, orderBy: {createdAt: "desc"}, select: {id: true, companyId: true, company: {select: {name: true}}, submittedByName: true, origin: true, name: true, description: true, instructions: true, originalName: true, documentFormat: true, status: true, fee: true, quoteAcceptedFee:true,quoteAcceptedAt:true, paymentStatus: true, reviewNote: true, createdAt: true, approvedTemplateId: true, revisionOfId: true}});
    const companies = actor.role === "master" ? await prisma.company.findMany({select: {id: true, name: true, companyCode: true}, orderBy: {name: "asc"}}) : [];
    const templateCompanyId = companyId || (actor.role === "master" ? query.get("templateCompanyId") : null);
    const company = templateCompanyId ? await prisma.company.findUnique({where: {id: templateCompanyId}, select: {id: true, companyCode: true}}) : null;
    const templates = company ? (await prisma.formTemplate.findMany({where: {OR: [{companyCode: company.companyCode}, {companyOwnerId: company.id}, {companyCode: null, OR: [{path: {startsWith: `${company.companyCode}/documents/`}}, {path: {startsWith: `companies/${company.companyCode}/documents/`}}, {storagePath: {startsWith: `${company.companyCode}/documents/`}}, {storagePath: {startsWith: `companies/${company.companyCode}/documents/`}}]}]}, include: eligibilityInclude(company.id)})).filter(row => companyTemplateAllowed(row, company, (row.storagePath ?? row.path).replace(/^companies\//, ""))).map(row => ({id: row.id, name: row.name, documentFormat: row.documentFormat, versionNumber: row.versionNumber})) : [];
    return NextResponse.json({requests, companies, templates, canSubmit: actor.role === "admin" || actor.role === "master", isMaster: actor.role === "master"});
  } catch (error) { return errorResponse(error); }
}
export async function POST(req: Request) {
  try {
    const actor = await documentActor();
    if (actor.role !== "admin" && actor.role !== "master") throw new RequestError("Company administrator access required.", 403);
    if (!(await consumeLimit("mapping-upload",actor.id,15,60))) throw new RequestError("Too many document requests.",429);
    const form = await req.formData();
    const companyId = actor.role === "master" ? String(form.get("companyId") ?? "") : actor.companyId;
    if (!companyId) throw new RequestError("Select a company.");
    const company = await prisma.company.findUnique({where: {id: companyId}});
    if (!company) throw new RequestError("Company not found.", 404);
    const file = form.get("file");
    const name = String(form.get("name") ?? "").trim();
    const description = String(form.get("description") ?? "").trim();
    const instructions = String(form.get("instructions") ?? "").trim();
    const revisionOfId = String(form.get("revisionOfId") ?? "").trim() || null;
    if (!(file instanceof File) || !name || name.length > 180 || description.length > 4000 || instructions.length > 8000) throw new RequestError("Provide a valid document name, file and instructions.");
    if (!file.size || file.size > MAX_DOCUMENT_SIZE) throw new RequestError("Choose a file smaller than 4 MB.");
    const format = file.name.toLowerCase().endsWith(".xlsx") ? "XLSX" : file.name.toLowerCase().endsWith(".pdf") ? "PDF" : null;
    if (!format) throw new RequestError("Only PDF and XLSX files are accepted.");
    if (revisionOfId) {
      const previous = await prisma.formTemplate.findUnique({where: {id: revisionOfId}, include: eligibilityInclude(company.id)});
      if (!previous || previous.documentFormat !== format || !companyTemplateAllowed(previous, company, (previous.storagePath ?? previous.path).replace(/^companies\//, ""))) throw new RequestError("Select an active approved document of the same format to revise.");
    }
    const bytes = Buffer.from(await file.arrayBuffer());
    try { if (format === "XLSX") await loadWorkbook(bytes); else await readPdfFields(bytes); } catch (error) { throw new RequestError(error instanceof Error ? error.message : "Invalid document."); }
    // Not in /documents: impossible to select this path through templateSource.
    const id = randomUUID();
    const sourcePath = `${company.id}/document-requests/${id}/original.${format.toLowerCase()}`;
    try {await requirePrivateCompanyStorage();} catch (error) {throw new RequestError(error instanceof Error ? error.message : "Storage privacy check failed.", 409);}
    const storage = supabaseServer.storage.from("companies");
    const {error} = await storage.upload(sourcePath, bytes, {upsert: false, contentType: format === "PDF" ? "application/pdf" : XLSX_MIME});
    if (error) throw new RequestError("Storage upload failed: " + error.message);
    try {
      const request = await prisma.companyDocumentRequest.create({data: {id, companyId, submittedById: actor.id, submittedByName: actor.username, origin: actor.role === "master" ? "MASTER" : "COMPANY", name, description, instructions, originalName: file.name.slice(0,255), sourcePath, documentFormat: format, revisionOfId, mappings: [], status: actor.role === "master" ? "MAPPING" : "SUBMITTED", paymentStatus: actor.role === "master" ? "WAIVED" : "UNPAID", fee: actor.role==="master"?null:COMPANY_DOCUMENT_BASE_FEE}});
      return NextResponse.json({id: request.id}, {status: 201});
    } catch (error) { await storage.remove([sourcePath]); throw error; }
  } catch (error) { return errorResponse(error); }
}
