import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/auth-options";
import { prisma } from "@/lib/prisma";
import { downloadTemplate, readPdfFields, registerTemplate, templateSource, templateWhere } from "@/lib/documents/templateStorage";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (session?.user.role !== "master") return NextResponse.json({ error: "Master access required." }, { status: 403 });
  try {
    const body = await req.json();
    if (typeof body?.path !== "string" || !body.path.toLowerCase().endsWith(".pdf")) return NextResponse.json({ error: "A PDF path is required." }, { status: 400 });
    const { bucket, path } = templateSource(body.path);
    const matches = await prisma.formTemplate.findMany({ where: templateWhere(bucket, path), take: 2 });
    if (matches.length > 1) return NextResponse.json({ error: "Duplicate template records exist. Resolve them before mapping." }, { status: 409 });
    let template = matches[0];
    // Empty historical metadata may represent an unprocessed PDF. Re-extract in that case.
    if (!template || !Array.isArray(template.fieldNames) || !template.fieldNames.length || !template.fieldNames.every(field => typeof field === "string")) {
      template = await registerTemplate(bucket, path, await readPdfFields(await downloadTemplate(bucket, path)));
    }
    const fields = Array.isArray(template.fieldNames) ? template.fieldNames.filter((field): field is string => typeof field === "string") : [];
    const mappings = await prisma.formFieldMapping.findMany({ where: { templateId: template.id } });
    return NextResponse.json({ template: { id: template.id, name: template.name, path: `${bucket}/${path}`, fields, mappings: Object.fromEntries(mappings.map(row => [row.pdfFieldName, row.mappedTo])) } });
  } catch (error) {
    console.error("Template mapping resolution failed", error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to load template metadata." }, { status: 500 });
  }
}
