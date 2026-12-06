import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/auth-options";
import { prisma } from "@/lib/prisma";

export async function GET(_req: Request, context: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions);
  if (session?.user.role !== "master") return NextResponse.json({ error: "Master access required." }, { status: 403 });
  const { id } = await context.params;
  const mappings = await prisma.formFieldMapping.findMany({ where: { templateId: id } });
  return NextResponse.json({ mappings });
}

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions);
  if (session?.user.role !== "master") return NextResponse.json({ error: "Master access required." }, { status: 403 });
  const { id } = await context.params;
  const body = await req.json();
  if (!Array.isArray(body?.mappings) || !body.mappings.every((mapping: unknown) => {
    if (!mapping || typeof mapping !== "object") return false;
    const row = mapping as Record<string, unknown>;
    return typeof row.pdfFieldName === "string" && typeof row.mappedTo === "string";
  })) return NextResponse.json({ error: "Invalid mappings payload." }, { status: 400 });
  const template = await prisma.formTemplate.findUnique({ where: { id } });
  if (!template) return NextResponse.json({ error: "Template not found." }, { status: 404 });
  if (template.approvalStatus) return NextResponse.json({error: "Approved or archived versions are immutable. Submit a revision instead."}, {status: 409});
  const mappings = new Map<string, string>();
  for (const row of body.mappings as { pdfFieldName: string; mappedTo: string }[]) {
    if (row.mappedTo.trim()) mappings.set(row.pdfFieldName, row.mappedTo.trim());
  }
  await prisma.$transaction([
    prisma.formFieldMapping.deleteMany({ where: { templateId: id } }),
    prisma.formFieldMapping.createMany({ data: [...mappings].map(([pdfFieldName, mappedTo]) => ({ templateId: id, pdfFieldName, mappedTo })) }),
  ]);
  return NextResponse.json({ success: true });
}
