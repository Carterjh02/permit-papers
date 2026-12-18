import { prisma } from "@/lib/prisma";
import { supabaseServer } from "@/lib/supabaseServer";
import { PDFDocument } from "pdf-lib";
import type { Prisma } from "@prisma/client";

export type TemplateBucket = "templates" | "companies";
export function cleanStoragePath(value: string): string {
  if (typeof value !== "string" || !value || value.includes("\\") ||
      value.split("/").some(part => !part || part === "." || part === ".." || /[\x00-\x1f]/.test(part))) {
    throw new Error("Invalid storage path.");
  }
  return value;
}
export function templateSource(raw: string, companyCode?: string) {
  const normalized = raw.replace(/\\/g, "/");
  const explicit = /^(templates|companies)\//.exec(normalized);
  const path = cleanStoragePath(explicit ? normalized.slice(explicit[0].length) : normalized);
  const companyPath = /^[^/]+\/documents\//.test(path);
  const bucket: TemplateBucket = explicit ? explicit[1] as TemplateBucket : companyPath ? "companies" : "templates";
  if (bucket === "companies" && (!companyPath || (companyCode && !path.startsWith(`${companyCode}/documents/`)))) {
    throw new Error("Company document is outside the permitted document folder.");
  }
  return { bucket, path };
}
export function templateWhere(bucket: TemplateBucket, path: string): Prisma.FormTemplateWhereInput {
  const variants = [path, `${bucket}/${path}`];
  return {
    AND: [
      { OR: [{ path: { in: variants } }, { storagePath: { in: variants } }] },
      bucket === "companies"
        ? { OR: [{ companyCode: path.split("/")[0] }, { companyCode: null }] }
        : { companyCode: null },
    ],
  };
}
export async function readPdfFields(bytes: Uint8Array) {
  if(bytes.length<5 || bytes.length>10*1024*1024 || Buffer.from(bytes.subarray(0,5)).toString("ascii")!=="%PDF-")throw new Error("Choose a valid PDF under 10 MB.");
  const pdf = await PDFDocument.load(bytes);
  return pdf.getForm().getFields().map(field => field.getName());
}
export async function registerTemplate(bucket: TemplateBucket, path: string, fields: string[]) {
  // Preserve existing IDs and mappings, including historical bucket-prefixed records.
  return prisma.$transaction(async tx => {
    // Serialize registration for this object without changing the schema.
    await tx.$queryRaw`SELECT 1::int FROM (SELECT pg_advisory_xact_lock(hashtext(${bucket + "/" + path}))) AS locked`;
    const matches = await tx.formTemplate.findMany({ where: templateWhere(bucket, path), orderBy: { createdAt: "asc" } });
    if (matches.length > 1) throw new Error("Duplicate template records exist. Resolve these records before registering this PDF.");
    const existing = matches[0];
    const data = { path, storagePath: path, fieldNames: fields,
      companyCode: bucket === "companies" ? path.split("/")[0] : null };
    if (existing?.approvalStatus) throw new Error("Approved document versions cannot be changed.");
    if (existing) return tx.formTemplate.update({ where: { id: existing.id }, data });
    if (bucket === "companies") {
      throw new Error("New company documents require approval through Document Requests.");
    }
    
    return tx.formTemplate.create({
      data: {
        ...data,
        name: path.split("/").pop()!,
        formType: "",
        mapping: {},
      },
    });
  });
}
export async function downloadTemplate(bucket: TemplateBucket, path: string) {
  const { data, error } = await supabaseServer.storage.from(bucket).download(path);
  if (error || !data) throw new Error(`Source document unavailable: ${bucket}/${path}: ${error?.message ?? "No data"}`);
  return Buffer.from(await data.arrayBuffer());
}
