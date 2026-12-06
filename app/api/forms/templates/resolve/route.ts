import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/auth-options";
import { prisma } from "@/lib/prisma";
import { downloadTemplate, readPdfFields, registerTemplate, templateSource, templateWhere } from "@/lib/documents/templateStorage";

import { canonicalKeys } from "@/lib/documents/canonicalData";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (session?.user.role !== "master") return NextResponse.json({ error: "Master access required." }, { status: 403 });
  try {
    const body = await req.json();
    if (typeof body?.path !== "string" || !/\.(pdf|xlsx)$/i.test(body.path)) return NextResponse.json({ error: "A PDF or XLSX path is required." }, { status: 400 });
    const { bucket, path } = templateSource(body.path);
    const matches = await prisma.formTemplate.findMany({ where: templateWhere(bucket, path), take: 2 });
    if (matches.length > 1) return NextResponse.json({ error: "Duplicate template records exist. Resolve them before mapping." }, { status: 409 });
    let template = matches[0];
    if (template?.approvalStatus) {
      const request = await prisma.companyDocumentRequest.findUnique({ where: { approvedTemplateId: template.id }, select: {id: true} });
      if (request) return NextResponse.json({ requestId: request.id, name: template.name });
      return NextResponse.json({error: "This archived version is immutable."}, {status: 409});
    }
    if (bucket === "companies" && !template) return NextResponse.json({error: "Unregistered company document. Submit it through Document Requests."}, {status: 400});
    if (!path.toLowerCase().endsWith(".pdf")) return NextResponse.json({error: "Workbook mapping is managed in Document Requests."}, {status: 400});
    // Empty historical metadata may represent an unprocessed PDF. Re-extract in that case.
    if (!template || !Array.isArray(template.fieldNames) || !template.fieldNames.length || !template.fieldNames.every(field => typeof field === "string")) {
      template = await registerTemplate(bucket, path, await readPdfFields(await downloadTemplate(bucket, path)));
    }
    const fields = Array.isArray(template.fieldNames) ? template.fieldNames.filter((field): field is string => typeof field === "string") : [];
    const mappings = await prisma.formFieldMapping.findMany({ where: { templateId: template.id } });
    return NextResponse.json({ template: { id: template.id, name: template.name, path: `${bucket}/${path}`, fields, keys: canonicalKeys, mappings: Object.fromEntries(mappings.map(row => [row.pdfFieldName, row.mappedTo])) } });
  } catch (error) {
    console.error("Template mapping resolution failed", error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to load template metadata." }, { status: 500 });
  }
}
