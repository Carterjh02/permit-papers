"use server";
import { getVerifiedSession } from "@/lib/security/session";

import { cleanStoragePath, templateSource, downloadTemplate, readPdfFields } from "@/lib/documents/templateStorage";

export async function extractPdfFieldsServer(bucket: string, storagePath: string) {
  const session = await getVerifiedSession();
  if (session?.user.role !== "master") throw new Error("Master access required.");
  if (bucket !== "templates" && bucket !== "companies") throw new Error("Invalid template bucket.");
  const source = templateSource(storagePath.startsWith(`${bucket}/`) ? storagePath : `${bucket}/${cleanStoragePath(storagePath)}`);
  return readPdfFields(await downloadTemplate(source.bucket, source.path));
}
