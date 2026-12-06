import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/auth-options";
import { prisma } from "@/lib/prisma";
import { supabaseServer } from "@/lib/supabaseServer";
import { cleanStoragePath, templateWhere, type TemplateBucket } from "@/lib/documents/templateStorage";
import type { Prisma } from "@prisma/client";

async function descendants(bucket: TemplateBucket, folder: string): Promise<string[]> {
  const paths: string[] = [];
  for (let offset = 0; ; offset += 100) {
    const { data, error } = await supabaseServer.storage.from(bucket).list(folder, { limit: 100, offset, sortBy: { column: "name", order: "asc" } });
    if (error) throw new Error(`Folder listing failed: ${error.message}`);
    for (const item of data ?? []) {
      const path = `${folder}/${item.name}`;
      if (item.id == null && item.metadata == null) paths.push(...await descendants(bucket, path));
      else paths.push(path);
    }
    if (!data || data.length < 100) break;
  }
  return paths;
}

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (session?.user.role !== "master") return NextResponse.json({ error: "Master access required." }, { status: 403 });
  try {
    const { bucket, paths, folder } = await req.json();
    if (bucket !== "templates" && bucket !== "companies") throw new Error("Invalid bucket.");
    if (!Array.isArray(paths) || !paths.length || paths.length > 100 || typeof folder !== "boolean") throw new Error("Invalid selection.");
    const roots = [...new Set<string>(paths.map(cleanStoragePath))];
    for (const path of roots) {
      // Never delete a company root, jobs, logos or any generated output.
      if (bucket === "companies" && !/^[^/]+\/documents\/.+/.test(path)) throw new Error("Select a file or subfolder inside a company's documents folder.");
    }
    const files = [...new Set(folder ? (await Promise.all(roots.map(path => descendants(bucket, path)))).flat() : roots)];
    // Include stale metadata under a deleted folder, even if its object is already absent.
    const clauses: Prisma.FormTemplateWhereInput[] = roots.map(path => folder ? {
      AND: [
        { OR: [path + "/", `${bucket}/${path}/`].flatMap(prefix => [{ path: { startsWith: prefix } }, { storagePath: { startsWith: prefix } }]) },
        bucket === "templates" ? { companyCode: null } : { OR: [{ companyCode: path.split("/")[0] }, { companyCode: null }] },
      ],
    } : templateWhere(bucket, path));
    const records = await prisma.formTemplate.findMany({ where: { OR: clauses }, select: { id: true } });
    const ids = records.map(record => record.id);
    if (await prisma.companyDocumentRequest.count({where: {OR: [{approvedTemplateId: {in: ids}}, {revisionOfId: {in: ids}}]}})) return NextResponse.json({error: "Deletion blocked: a document request or approved version references this file."}, {status: 409});
    const references: Prisma.JobDocumentWhereInput[] = [{ templateId: { in: ids } }];
    for (const path of roots) {
      for (const variant of [path, `${bucket}/${path}`]) {
        const match = folder ? { startsWith: variant + "/" } : { equals: variant };
        references.push({ templateSourcePath: match }, { templatePath: match });
      }
    }
    const used = await prisma.jobDocument.count({ where: { OR: references } });
    if (used) return NextResponse.json({ error: `Deletion blocked: ${used} existing job document(s) reference this selection. Remove those associations deliberately before deleting the source.` }, { status: 409 });
    // Storage and Postgres are separate systems. Delete objects first, then metadata.
    // A retry can clean up metadata after a partial failure; never delete job rows.
    for (let i = 0; i < files.length; i += 100) {
      const { error } = await supabaseServer.storage.from(bucket).remove(files.slice(i, i + 100));
      if (error) throw new Error(`Storage deletion incomplete: ${error.message}. Retry the same selection.`);
    }
    // Confirm all requested objects are absent before removing metadata. Missing objects are
    // acceptable on retry; storage errors or incomplete removals must not report success.
    if (folder) {
      for (const path of roots) {
        if ((await descendants(bucket, path)).length) throw new Error("Folder still contains storage objects. Retry deletion before removing metadata.");
      }
    } else {
      for (const path of files) {
        const parts = path.split("/");
        const name = parts.pop()!;
        for (let offset = 0; ; offset += 100) {
          const { data, error } = await supabaseServer.storage.from(bucket).list(parts.join("/"), { search: name, limit: 100, offset, sortBy: { column: "name", order: "asc" } });
          if (error) throw new Error(`Deletion verification failed: ${error.message}. Retry the same selection.`);
          if (data?.some(item => item.name === name && (item.id != null || item.metadata != null))) throw new Error(`Storage object remains: ${path}. Retry deletion.`);
          if (!data || data.length < 100) break;
        }
      }
    }
    try {
      await prisma.$transaction(async tx => {
        if (await tx.jobDocument.count({ where: { OR: references } })) throw new Error("A job reference was added during deletion.");
        await tx.formFieldMapping.deleteMany({ where: { templateId: { in: ids } } });
        await tx.formTemplate.deleteMany({ where: { id: { in: ids } } });
      });
    } catch (err) {
      console.error("Storage removed but metadata cleanup failed", { bucket, roots, err });
      return NextResponse.json({ error: "Storage objects were removed but database cleanup failed. Retry the same paths through this endpoint after resolving the database error." }, { status: 500 });
    }
    return NextResponse.json({ success: true, paths: files, removedTemplates: ids.length });
  } catch (err) {
    console.error("Template deletion failed", err);
    return NextResponse.json({ error: err instanceof Error ? err.message : "Deletion failed." }, { status: 400 });
  }
}
