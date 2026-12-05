import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/auth-options";
import { supabaseServer } from "@/lib/supabaseServer";
import { cleanStoragePath, templateSource, readPdfFields, registerTemplate, downloadTemplate } from "@/lib/documents/templateStorage";
import { prisma } from "@/lib/prisma";

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (session?.user.role !== "master") return NextResponse.json({ error: "Master access required." }, { status: 403 });
  try {
    const form = await req.formData();
    const file = form.get("file");
    const bucket = form.get("bucket");
    if (!(file instanceof File) || (bucket !== "templates" && bucket !== "companies")) throw new Error("Invalid file or bucket.");
    const path = cleanStoragePath(String(form.get("path") ?? ""));
    if (bucket === "companies") {
      templateSource(`companies/${path}`);
      if (!await prisma.company.findFirst({ where: { companyCode: path.split("/")[0] } })) throw new Error("Unknown company.");
    }
    const folder = bucket === "templates" && path.endsWith("/.keep") && file.size === 0;
    if (!folder && !path.toLowerCase().endsWith(".pdf")) throw new Error("Only PDF files are supported.");
    const bytes = Buffer.from(await file.arrayBuffer());
    const fields = folder ? [] : await readPdfFields(bytes);
    // Do not silently overwrite a different source or invalidate saved mappings.
    const storage = supabaseServer.storage.from(bucket);
    const { error } = await storage.upload(path, bytes, { upsert: false, contentType: folder ? "application/octet-stream" : "application/pdf" });
    if (error) {
      let existing: Buffer;
      try { existing = await downloadTemplate(bucket, path); } catch { throw new Error(`Storage upload failed: ${error.message}`); }
      if (!existing.equals(bytes)) return NextResponse.json({ error: "A different file already exists at this path. Use a different filename or delete the unused original first." }, { status: 409 });
      // Identical retries can repair metadata after a previous partial failure.
    }
    let templateId: string | null = null;
    if (!folder) {
      try { templateId = (await registerTemplate(bucket, path, fields)).id; }
      catch (err) {
        console.error("Template registration failed", { bucket, path, err });
        return NextResponse.json({ error: "PDF is stored, but database registration failed. Retry the identical file after resolving the database error.", path, bucket }, { status: 500 });
      }
    }
    const { data } = await storage.createSignedUrl(path, 3600);
    return NextResponse.json({ success: true, bucket, path, templateId, fieldCount: fields.length, signedUrl: data?.signedUrl ?? null, jobFolderPath: path });
  } catch (err) {
    console.error("Template upload failed", err);
    return NextResponse.json({ error: err instanceof Error ? err.message : "Upload failed." }, { status: 400 });
  }
}
