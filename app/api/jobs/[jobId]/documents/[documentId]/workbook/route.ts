import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { documentActor, canAccess, RequestError } from "@/lib/documents/requestAuth";
import { requirePrivateCompanyStorage } from "@/lib/documents/privateStorage";
import { downloadTemplate, cleanStoragePath } from "@/lib/documents/templateStorage";
import { XLSX_MIME, MAX_DOCUMENT_SIZE } from "@/lib/documents/excel";
import { readWorkbookPreview, editGeneratedWorkbook } from "@/lib/documents/workbookPreview";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = {params: Promise<{jobId: string; documentId: string}>};
const headers = {"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"};
async function source(context: Context) {
  const actor = await documentActor();
  const {jobId, documentId} = await context.params;
  const doc = await prisma.jobDocument.findFirst({where: {id: documentId, jobId}, include: {job: {include: {company: true}}}});
  if (!doc || !canAccess(actor, doc.job.companyId)) throw new RequestError("Workbook not found.", 404);
  const path = doc.templateOutputPath;
  if (!path || !path.toLowerCase().endsWith(".xlsx") || !path.startsWith(`${doc.job.company.companyCode}/jobs/${doc.job.jobNumber}/`)) throw new RequestError("Generated workbook not found.", 404);
  await requirePrivateCompanyStorage();
  const bytes = await downloadTemplate("companies", cleanStoragePath(path));
  if (bytes.length > MAX_DOCUMENT_SIZE) throw new RequestError("Workbook exceeds the 4 MB editor limit. Use the original download instead.", 413);
  const name = (doc.templateName.replace(/\.(pdf|xlsx)$/i, "").replace(/[\\/:*?"<>|\x00-\x1f]/g, "_").trim().slice(0, 140) || "document") + ".xlsx";
  const fingerprint = createHash("sha256").update(bytes).digest("hex");
  return {bytes, name, fingerprint};
}
function fail(error: unknown) {
  console.error("Workbook preview operation", error);
  return NextResponse.json({error: error instanceof RequestError ? error.message : "Workbook could not be processed. Download the original or reload and try again."}, {status: error instanceof RequestError ? error.status : 400, headers});
}
export async function GET(req: Request, context: Context) {
  try {
    const {bytes, name, fingerprint} = await source(context);
    const sheet = new URL(req.url).searchParams.get("sheet") ?? undefined;
    return NextResponse.json(await readWorkbookPreview(bytes, name, fingerprint, sheet), {headers});
  } catch (error) { return fail(error); }
}
export async function POST(req: Request, context: Context) {
  try {
    const {bytes, name, fingerprint} = await source(context);
    const body = await req.json();
    if (body?.fingerprint !== fingerprint) throw new RequestError("This workbook was regenerated. Reload the preview before saving.", 409);
    let output: Buffer;
    try { output = await editGeneratedWorkbook(bytes, body.edits); }
    catch (error) { throw new RequestError(error instanceof Error ? error.message : "Invalid workbook edits."); }
    // Return a local copy only. Never update the source, job output or template in Storage.
    return new Response(new Uint8Array(output), {headers: {...headers, "Content-Type": XLSX_MIME, "Content-Disposition": `attachment; filename="workbook.xlsx"; filename*=UTF-8''${encodeURIComponent(name)}`}});
  } catch (error) { return fail(error); }
}
