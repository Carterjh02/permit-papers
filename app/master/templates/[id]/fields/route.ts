import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/auth-options";
import { prisma } from "@/lib/prisma";
import { templateSource, downloadTemplate } from "@/lib/documents/templateStorage";
import { PDFDocument } from "pdf-lib";

export async function GET(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions);
  if (session?.user.role !== "master") return NextResponse.json({ error: "Master access required." }, { status: 403 });
  const { id } = await context.params;
  const template = await prisma.formTemplate.findUnique({ where: { id } });
  if (!template) return NextResponse.json({ error: "Template not found." }, { status: 404 });
  try {
    const source = templateSource(template.path || template.storagePath || "", template.companyCode ?? undefined);
    const pdf = await PDFDocument.load(await downloadTemplate(source.bucket, source.path));
    return NextResponse.json({ fields: pdf.getForm().getFields().map(field => ({ name: field.getName(), type: field.constructor.name })) });
  } catch (err) { console.error("Template field extraction failed", err); return NextResponse.json({ error: "Unable to extract PDF fields." }, { status: 500 }); }
}
