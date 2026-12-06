export interface FolderItem { name: string; type: "folder"; }
export interface FileItem { name: string; type: "file"; path: string; }
export interface FolderListing { folders: FolderItem[]; files: FileItem[]; }

export async function listFolder(bucket: "templates" | "companies", path: string, jobMode = false): Promise<FolderListing> {
  const clean = path.replace(/\/+$/, "");
  const response = await fetch("/api/storage/list", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ bucket, path: clean, jobMode }),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? "Folder listing failed.");
  const items: { name: string; id: string | null; metadata: unknown }[] = result.items ?? [];
  const folders: FolderItem[] = [];
  const files: FileItem[] = [];
  for (const item of items) {
    if (item.name.startsWith(".")) continue;
    if (item.id == null && item.metadata == null) {
      if (bucket === "companies" && (item.name === "jobs" || item.name === "logos")) continue;
      folders.push({ name: item.name, type: "folder" });
    } else {
      files.push({ name: item.name, type: "file", path: clean ? `${clean}/${item.name}` : item.name });
    }
  }
  return { folders: folders.sort((a, b) => a.name.localeCompare(b.name)), files: files.sort((a, b) => a.name.localeCompare(b.name)) };
}
