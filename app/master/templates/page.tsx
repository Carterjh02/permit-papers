"use server";

import {requireMasterPage} from "@/lib/security/session";
import Link from "next/link";
import { CloudUpload } from "lucide-react";
import TreeWrapper from "./TreeWrapper";
import type { FolderNode, SupabaseFile } from "@/app/components/FolderTree";
import { supabaseServer } from "@/lib/supabaseServer";
import "./master-templates.css";

/* -----------------------------------------------------------
   Existing bucket-aware Supabase listing is preserved.
   The shared FolderTree component used elsewhere is unchanged.
   ----------------------------------------------------------- */

async function listFolder(bucket: "templates" | "companies", path: string) {
  const clean = path.replace(/\/$/, "");
  const prefix = clean === "" ? "" : `${clean}/`;

  const storage = supabaseServer.storage.from(bucket);
  const data = [];
  for (let offset = 0; ; offset += 100) {
    const { data: page, error } = await storage.list(clean, { limit: 100, offset, sortBy: { column: "name", order: "asc" } });
    if (error) throw new Error(`Unable to list ${bucket} documents: ${error.message}`);
    data.push(...(page ?? []));
    if (!page || page.length < 100) break;
  }

  const folders: { name: string }[] = [];
  const files: SupabaseFile[] = [];

  for (const item of data || []) {
    if (item.name.startsWith(".")) continue;

    // Preserve the existing company-bucket exclusions.
    if (bucket === "companies" && item.id == null && item.metadata == null) {
      if (item.name === "jobs" || item.name === "logos") continue;
    }

    if (item.id == null && item.metadata == null) {
      if (bucket === "companies" && clean && !clean.includes("/") && item.name !== "documents") continue;
      folders.push({ name: item.name });
    } else if (/\.(pdf|xlsx)$/i.test(item.name) && (bucket !== "companies" || clean.split("/")[1] === "documents")) {
      files.push({
        name: item.name,
        path: prefix + item.name,
      });
    }
  }

  return { folders, files };
}

async function buildTree(
  bucket: "templates" | "companies",
  path: string
): Promise<FolderNode> {
  const clean = path.replace(/\/+$/, "");
  const { folders, files } = await listFolder(bucket, clean);

  const children = await Promise.all(
    folders.map((folder) =>
      buildTree(
        bucket,
        clean === "" ? folder.name : `${clean}/${folder.name}`
      )
    )
  );

  return {
    name:
      clean === ""
        ? bucket === "templates"
          ? "Templates"
          : "Companies"
        : clean.split("/").pop()!,
    fullPath: clean,
    folders: children,
    files,
  };
}

export default async function MasterTemplatesPage() {
  await requireMasterPage();
  // Keep the two real storage buckets and their existing tree structure.
  const [templatesRoot, companiesRoot] = await Promise.all([
    buildTree("templates", ""),
    buildTree("companies", ""),
  ]);

  return (
    <div className="mt-page">
      <section className="master-hero mt-hero">
        <div className="master-hero-content mt-hero-layout">
          <div>
            <p className="master-eyebrow">Templates</p>
            <h1>Master Templates</h1>
            <p>Manage platform templates and company documents.</p>
            <span className="master-hero-underline" aria-hidden="true" />
          </div>

          <Link href="/master/templates/new" className="mt-primary-button">
            <CloudUpload size={21} aria-hidden="true" />
            Upload New Template
          </Link>
        </div>
      </section>

      <div className="mt-content">
        <TreeWrapper root={templatesRoot} expandedPaths={new Set([""])} />
        <TreeWrapper root={companiesRoot} expandedPaths={new Set([""])} />
      </div>
    </div>
  );
}
