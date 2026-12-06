import type { FolderNode } from "@/app/components/FolderTree";

// Job-mode listings are already filtered by backend eligibility. Do not move old
// objects: jobs and template versions must keep referencing their original paths.
// Flatten only the exact version folders created by the previous approval flow.
export function flattenApprovedCompanyFolders(node: FolderNode): FolderNode {
  if (!/^[^/]+\/documents$/.test(node.fullPath)) return node;
  const approved = node.folders.find(folder => folder.name === "approved");
  if (!approved) return node;
  const versions = approved.folders.filter(folder => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(folder.name));
  const files = [...node.files, ...versions.flatMap(version => version.files)];
  // Preserve any non-version folders, unexpected child folders or direct files.
  const remaining = {...approved, folders: approved.folders.flatMap(folder => versions.includes(folder)
    ? folder.folders.length ? [{...folder, files: []}] : [] : [folder])};
  const used = new Set<string>();
  const shown = files.map(file => {
    let name = file.name, suffix = 2;
    while (used.has(name.toLowerCase())) name = `${file.name} (${suffix++})`;
    used.add(name.toLowerCase());
    return name === file.name ? file : {...file, name};
  });
  return {...node, files: shown.sort((a,b) => a.name.localeCompare(b.name)), folders: node.folders.flatMap(folder => folder !== approved ? [folder] : remaining.files.length || remaining.folders.length ? [remaining] : [])};
}
