"use client";

import {
  Fragment,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
} from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import type { FolderNode, SupabaseFile } from "@/app/components/FolderTree";
import {
  Building2,
  ChevronDown,
  ChevronRight,
  ChevronsDown,
  ChevronsUp,
  FileText,
  Folder,
  FolderOpen,
  Layers3,
  MoreHorizontal,
  Search,
  X,
} from "lucide-react";

type Bucket = "templates" | "companies";

type MenuState = {
  key: string;
  paths: string[];
  folderPath: string | null;
  label: string;
  top: number;
  left: number;
};

type TreeProps = {
  root: FolderNode;
  expandedPaths: Set<string>;
};

function countFiles(node: FolderNode): number {
  return node.files.length + node.folders.reduce(
    (total, child) => total + countFiles(child),
    0
  );
}

function folderPaths(node: FolderNode): string[] {
  return [
    node.fullPath,
    ...node.folders.flatMap(folderPaths),
  ];
}

function descendantFiles(node: FolderNode): SupabaseFile[] {
  return [
    ...node.files,
    ...node.folders.flatMap(descendantFiles),
  ];
}

function filterTree(node: FolderNode, term: string): FolderNode | null {
  if (!term) return node;

  // When the folder name matches, include its full contents.
  if (node.name.toLocaleLowerCase().includes(term)) return node;

  const folders = node.folders
    .map((child) => filterTree(child, term))
    .filter((child): child is FolderNode => child !== null);

  const files = node.files.filter((file) =>
    file.name.toLocaleLowerCase().includes(term)
  );

  return folders.length || files.length
    ? { ...node, folders, files }
    : null;
}

function orderedFolders(folders: FolderNode[]): FolderNode[] {
  return [...folders].sort((a, b) => {
    const aNoc = a.name.toLocaleLowerCase() === "notice of commencement";
    const bNoc = b.name.toLocaleLowerCase() === "notice of commencement";
    if (aNoc !== bNoc) return aNoc ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
}

export default function TreeWrapper({ root, expandedPaths }: TreeProps) {
  const router = useRouter();
  const bucket: Bucket = root.name === "Templates" ? "templates" : "companies";
  const isTemplates = bucket === "templates";

  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState<Set<string>>(
    () => new Set(expandedPaths)
  );
  const [openMenu, setOpenMenu] = useState<MenuState | null>(null);
  const menuAreaRef = useRef<HTMLDivElement>(null);
  const menuTriggerRef = useRef<HTMLButtonElement>(null);

  const term = search.trim().toLocaleLowerCase();
  const displayedRoot = useMemo(
    () => filterTree(root, term) ?? { ...root, folders: [], files: [] },
    [root, term]
  );

  useEffect(() => {
    if (openMenu === null) return;

    const closeOutside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (menuAreaRef.current?.contains(target)) return;
      if (menuTriggerRef.current?.contains(target)) return;
      setOpenMenu(null);
    };
    const close = () => setOpenMenu(null);
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [openMenu]);

  const allFolderCount = root.folders.length;
  const visibleRowCount = displayedRoot.folders.length + displayedRoot.files.length;

  function toggle(path: string) {
    setExpanded((previous) => {
      const next = new Set(previous);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }

  function mapFiles(paths: string[]) {
    if (paths.length === 0) return;
    // Keep the existing batch mapping route and bucket-prefixed paths.
    // A folder maps its actual descendant files rather than its folder name.
    const encoded = paths
      .map((path) => encodeURIComponent(`${bucket}/${path}`))
      .join(",");
    setOpenMenu(null);
    router.push(`/master/templates/map/batch?paths=${encoded}`);
  }

  function renderFile(file: SupabaseFile, depth: number) {
    const key = `file:${file.path}`;
    const isPdf = file.name.toLocaleLowerCase().endsWith(".pdf");
    return (
      <tr className="mt-tree-row" key={key}>
        <td>
          <div
            className="mt-tree-name"
            style={{ paddingLeft: `${depth * 1.05}rem` }}
          >
            <span className="mt-chevron-spacer" aria-hidden="true" />
            <FileText size={19} className="mt-file-icon" aria-hidden="true" />
            <button
              type="button"
              className="mt-tree-name-button"
              title={isPdf ? "Open PDF field mapping" : "Open file mapping"}
              onClick={() => mapFiles([file.path])}
            >
              {file.name}
            </button>
          </div>
        </td>
        <td><span className="mt-type-pill mt-type-file">File</span></td>
        <td className="mt-items-count">—</td>
        <td className="mt-menu-cell">
          {renderMenu(key, [file.path], null, isPdf ? "Map PDF Fields" : "Map File")}
        </td>
      </tr>
    );
  }

  function renderMenu(
    key: string,
    paths: string[],
    folderPath: string | null,
    label = "Map All Files"
  ) {
    const isOpen = openMenu?.key === key;

    function toggleMenu(event: MouseEvent<HTMLButtonElement>) {
      if (isOpen) {
        setOpenMenu(null);
        return;
      }

      menuTriggerRef.current = event.currentTarget;
      const rect = event.currentTarget.getBoundingClientRect();
      const width = 185;
      const estimatedHeight = folderPath !== null ? 100 : 58;
      const below = rect.bottom + 7;
      const top = below + estimatedHeight > window.innerHeight
        ? Math.max(8, rect.top - estimatedHeight - 7)
        : below;
      const left = Math.max(
        8,
        Math.min(rect.right - width, window.innerWidth - width - 8)
      );

      setOpenMenu({ key, paths, folderPath, label, top, left });
    }

    return (
      <button
        type="button"
        className="mt-more-button"
        aria-label="More actions"
        aria-expanded={isOpen}
        aria-haspopup="menu"
        onClick={toggleMenu}
      >
        <MoreHorizontal size={19} aria-hidden="true" />
      </button>
    );
  }

  function renderFolder(node: FolderNode, depth: number) {
    const isOpen = term.length > 0 || expanded.has(node.fullPath);
    const files = descendantFiles(node).map((item) => item.path);
    const id = `${bucket}:${node.fullPath}`;
    const sortedChildren = orderedFolders(node.folders);
    return (
      <Fragment key={`folder:${id}`}>
        <tr className="mt-tree-row">
          <td>
            <div
              className="mt-tree-name"
              style={{ paddingLeft: `${depth * 1.05}rem` }}
            >
              <button
                type="button"
                className="mt-chevron-button"
                aria-label={`${isOpen ? "Collapse" : "Expand"} ${node.name}`}
                aria-expanded={isOpen}
                onClick={() => toggle(node.fullPath)}
              >
                {isOpen
                  ? <ChevronDown size={17} aria-hidden="true" />
                  : <ChevronRight size={17} aria-hidden="true" />}
              </button>
              {isOpen
                ? <FolderOpen size={21} className="mt-folder-icon" aria-hidden="true" />
                : <Folder size={21} className="mt-folder-icon" aria-hidden="true" />}
              <button
                type="button"
                className="mt-tree-name-button"
                aria-expanded={isOpen}
                onClick={() => toggle(node.fullPath)}
              >
                {node.name}
              </button>
            </div>
          </td>
          <td><span className="mt-type-pill">Folder</span></td>
          <td className="mt-items-count">
            {files.length} {files.length === 1 ? "item" : "items"}
          </td>
          <td className="mt-menu-cell">
            {renderMenu(id, files, node.fullPath, "Map Folder Files")}
          </td>
        </tr>
        {isOpen && (
          <>
            {sortedChildren.map((child) => renderFolder(child, depth + 1))}
            {[...node.files]
              .sort((a, b) => a.name.localeCompare(b.name))
              .map((file) => renderFile(file, depth + 1))}
            {node.folders.length === 0 && node.files.length === 0 && (
              <tr key={`empty:${id}`} className="mt-tree-row">
                <td colSpan={4} className="mt-empty-folder">This folder is empty.</td>
              </tr>
            )}
          </>
        )}
      </Fragment>
    );
  }

  const Icon = isTemplates ? Layers3 : Building2;
  const label = isTemplates ? "Templates" : "Companies";
  const subtitle = isTemplates
    ? "Global templates available across all companies."
    : "Company-specific documents and resources.";

  return (
    <section className="mt-section" aria-label={`${label} library`}>
      <div className="mt-section-head">
        <div className="mt-section-heading">
          <span className="mt-section-icon"><Icon size={25} aria-hidden="true" /></span>
          <div>
            <h2>{label}</h2>
            <p>{subtitle}</p>
          </div>
        </div>
        <span className="mt-folder-count">
          <Folder size={18} aria-hidden="true" />
          {allFolderCount} {allFolderCount === 1 ? "Folder" : "Folders"}
        </span>
      </div>

      <div className="mt-tree-controls">
        <div className="mt-tree-search">
          <Search size={20} aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={isTemplates ? "Search templates..." : "Search companies..."}
            aria-label={`Search ${label.toLowerCase()}`}
          />
          {search && (
            <button type="button" className="mt-clear-search" onClick={() => setSearch("")} aria-label="Clear search">
              <X size={16} />
            </button>
          )}
        </div>
        <div className="mt-tree-control-actions">
          <button
            type="button"
            className="mt-outline-button"
            onClick={() => { setSearch(""); setExpanded(new Set(folderPaths(root))); }}
          >
            <ChevronsDown size={18} aria-hidden="true" /> Expand All
          </button>
          <button
            type="button"
            className="mt-outline-button"
            onClick={() => { setSearch(""); setExpanded(new Set([""])); }}
          >
            <ChevronsUp size={18} aria-hidden="true" /> Collapse All
          </button>
        </div>
      </div>

      <div className="mt-table-scroll">
        <table className="mt-tree-table">
          <thead>
            <tr><th scope="col">Name</th><th scope="col">Type</th><th scope="col">Items</th><th scope="col" className="mt-actions-heading"><span className="sr-only">Actions</span></th></tr>
          </thead>
          <tbody>
            {orderedFolders(displayedRoot.folders).map((folder) => renderFolder(folder, 0))}
            {[...displayedRoot.files]
              .sort((a, b) => a.name.localeCompare(b.name))
              .map((file) => renderFile(file, 0))}
            {visibleRowCount === 0 && (
              <tr><td colSpan={4} className="mt-tree-empty">
                {term ? "No matching files or folders." : "No files or folders found."}
              </td></tr>
            )}
          </tbody>
        </table>
      </div>

      {openMenu && typeof document !== "undefined" &&
        createPortal(
          <div
            ref={menuAreaRef}
            role="menu"
            className="mt-row-menu mt-row-menu-portal"
            style={{ top: openMenu.top, left: openMenu.left }}
          >
            {openMenu.folderPath !== null && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  toggle(openMenu.folderPath!);
                  setOpenMenu(null);
                }}
              >
                {expanded.has(openMenu.folderPath) ? "Collapse Folder" : "Expand Folder"}
              </button>
            )}
            {openMenu.paths.length > 0 && (
              <button
                type="button"
                role="menuitem"
                onClick={() => mapFiles(openMenu.paths)}
              >
                {openMenu.label} ({openMenu.paths.length})
              </button>
            )}
          </div>,
          document.querySelector(".master-root") ?? document.body
        )}
    </section>
  );
}
