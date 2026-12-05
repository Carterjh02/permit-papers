"use server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/auth-options";
import { cleanStoragePath, templateSource, downloadTemplate, readPdfFields } from "@/lib/documents/templateStorage";

export async function extractPdfFieldsServer(bucket: string, storagePath: string) {
  const session = await getServerSession(authOptions);
  if (session?.user.role !== "master") throw new Error("Master access required.");
  if (bucket !== "templates" && bucket !== "companies") throw new Error("Invalid template bucket.");
  const source = templateSource(storagePath.startsWith(`${bucket}/`) ? storagePath : `${bucket}/${cleanStoragePath(storagePath)}`);
  return readPdfFields(await downloadTemplate(source.bucket, source.path));
}
