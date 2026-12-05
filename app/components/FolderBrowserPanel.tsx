"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Building2, Check, ChevronDown, ChevronRight, FileText, FolderOpen,
  MapPin, Plus, RefreshCw, Search, Upload, X,
} from "lucide-react";
import { listFolder } from "@/lib/supabase/listFolder";
import { supabaseClient } from "@/lib/supabaseClient";
import FolderTree, { type FolderNode, type SupabaseFile } from "@/app/components/FolderTree";
import { extractCountiesFromTree } from "@/lib/filters/extractCounties";
import { extractCitiesFromTree } from "@/lib/filters/extractCities";
import { filterTree } from "@/lib/filters/filterTree";

interface FolderBrowserPanelProps {
  mode: "job" | "master";
  initialPath?: string;
  companyCode?: string;
  onClose: () => void;
  onUploadComplete?: (path: string | string[]) => void;
  onSelectFile: (paths: string[]) => void;
  defaultTree?: "templates" | "companies";
}

type BrowserTree = { templates: FolderNode; companies: FolderNode };
type TreeChoice = "root" | "templates" | "companies";

// Retains the existing bucket-specific recursive folder listing.
async function buildTree(bucket: "templates" | "companies", path: string): Promise<FolderNode> {
  const clean = path.replace(/\/+$/, "");
  const { folders, files } = await listFolder(bucket, clean);
  const children = await Promise.all(
    folders
      .filter((folder) => !folder.name.startsWith("."))
      .map((folder) => buildTree(bucket, clean ? `${clean}/${folder.name}` : folder.name))
  );

  return {
    name: clean ? clean.split("/").pop()! : bucket === "templates" ? "Templates" : "Companies",
    fullPath: clean,
    folders: children,
    files: files.filter((file) => !file.name.startsWith(".")),
  };
}

function countFiles(folder: FolderNode): number {
  return folder.files.length + folder.folders.reduce((total, child) => total + countFiles(child), 0);
}

export default function FolderBrowserPanel({
  mode,
  initialPath = "",
  companyCode,
  onClose,
  onSelectFile,
  onUploadComplete,
  defaultTree,
}: FolderBrowserPanelProps) {
  const [currentPath, setCurrentPath] = useState(initialPath);
  const [activeTree, setActiveTree] = useState<TreeChoice>(defaultTree ?? "root");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [tree, setTree] = useState<BrowserTree | null>(null);
  const [selectedCounty, setSelectedCounty] = useState("");
  const [selectedCity, setSelectedCity] = useState("");
  const [selectedFiles, setSelectedFiles] = useState<SupabaseFile[]>([]);

  // Templates can be browsed immediately. Company Documents starts collapsed.
  const [templatesExpanded, setTemplatesExpanded] = useState(true);
  const [companiesExpanded, setCompaniesExpanded] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      // Keep the existing storage scopes and selection behavior unchanged.
      const [templatesRoot, companiesRoot] = await Promise.all([
        buildTree("templates", ""),
        buildTree("companies", companyCode ? `${companyCode}/documents` : ""),
      ]);
      setTree({ templates: templatesRoot, companies: companiesRoot });
    } catch (error) {
      console.error("Folder load error:", error);
      setLoadError("Documents could not be loaded. Try refreshing.");
    } finally {
      setLoading(false);
    }
  }, [companyCode]);

  // Fetch once on open or company change, not on every county/city selection.
  useEffect(() => {
    Promise.resolve().then(() => void load());
  }, [load]);

  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [onClose]);

  const counties = useMemo(() => (tree ? extractCountiesFromTree(tree.templates) : []), [tree]);
  const cities = useMemo(
    () => (tree && selectedCounty ? extractCitiesFromTree(tree.templates, selectedCounty) : []),
    [tree, selectedCounty]
  );

  // County/city filtering only applies to Templates, never Company Documents.
  const filtered = useMemo(() => {
    if (!tree) return null;
    if (!selectedCounty) {
      return { tree, paths: new Set<string>() };
    }
    const result = filterTree(tree.templates, selectedCounty, selectedCity);
    return {
      tree: {
        templates: result.mergedTree ?? { ...tree.templates, folders: [], files: [] },
        companies: tree.companies,
      },
      paths: result.expandedPaths,
    };
  }, [tree, selectedCounty, selectedCity]);

  const filtersComplete = Boolean(selectedCounty && selectedCity);

  // FolderTree uses fullPath keys. Templates' bucket root is "" and MUST be
  // included; the previous code added "templates" instead, which could not open it.
  const expandedPaths = useMemo(() => {
    const paths = new Set<string>();
    if (!tree || !filtered) return paths;
    if (templatesExpanded) {
      paths.add(filtered.tree.templates.fullPath); // Usually "".
      if (filtersComplete) filtered.paths.forEach((path) => paths.add(path));
    }
    if (companiesExpanded) {
      paths.add(filtered.tree.companies.fullPath); // "<companyCode>/documents" in job mode.
    }
    return paths;
  }, [tree, filtered, templatesExpanded, companiesExpanded, filtersComplete]);

  function toggleFileSelection(file: SupabaseFile) {
    setSelectedFiles((previous) =>
      previous.some((existing) => existing.path === file.path)
        ? previous.filter((existing) => existing.path !== file.path)
        : [...previous, file]
    );
  }

  function handleCountyChange(county: string) {
    setSelectedCounty(county);
    setSelectedCity("");
    setTemplatesExpanded(true);
    // Company Documents returns to its collapsed default until both filters are set.
    setCompaniesExpanded(false);
  }

  function handleCityChange(city: string) {
    setSelectedCity(city);
    if (selectedCounty && city) {
      // Both filters applied: open the matching templates AND Company Documents.
      setTemplatesExpanded(true);
      setCompaniesExpanded(true);
    } else {
      setCompaniesExpanded(false);
    }
  }

  function clearFilters() {
    setSelectedCounty("");
    setSelectedCity("");
    setTemplatesExpanded(true);
    setCompaniesExpanded(false);
  }

  // Existing master-folder creation and upload operations are intentionally kept.
  const createFolder = async (name: string) => {
    if (mode !== "master") return;
    const base = currentPath.replace(/\/+$/, "");
    const fullPath = (base ? `${base}/${name}` : name) + "/.keep";
    const { error } = await supabaseClient.storage
      .from("templates")
      .upload(fullPath, new Blob([""]));
    if (error) {
      console.error("Create folder error:", error);
      return;
    }
    await load();
  };

  const handleUpload = async (files: File[]) => {
    if (mode !== "master") {
      console.warn("Upload blocked: only master users may upload files.");
      return;
    }
    if (activeTree !== "templates" && activeTree !== "companies") return;
    const base = currentPath.replace(/\/+$/, "");

    for (const file of files) {
      const cleanName = file.name.replace(/\\/g, "/");
      const fullPath = base ? `${base}/${cleanName}` : cleanName;
      const formData = new FormData();
      formData.append("file", file);
      formData.append("bucket", activeTree);
      formData.append("path", fullPath);
      if (activeTree === "companies" && companyCode) {
        formData.append("companyCode", companyCode);
      }
      const response = await fetch("/api/storage/upload", {
        method: "POST",
        body: formData,
      });
      const result = await response.json();
      if (!response.ok) {
        console.error("Upload error:", result.error);
        continue;
      }
      onUploadComplete?.(fullPath);
    }
    await load();
  };

  const showTemplates = mode === "job" || activeTree === "root" || activeTree === "templates";
  const showCompanies = mode === "job" || activeTree === "root" || activeTree === "companies";
  const canManageMaster = mode === "master";

  const renderTreeSection = (
    section: "templates" | "companies",
    node: FolderNode,
    isExpanded: boolean,
    setExpanded: (open: boolean) => void
  ) => {
    const isTemplate = section === "templates";
    const Icon = isTemplate ? FolderOpen : Building2;
    const sectionTitle = isTemplate ? "Permit Form Templates" : "Company Documents";

    return (
      <section key={section} className="min-w-0 overflow-hidden rounded-2xl border border-[var(--border-color)] bg-[var(--card-bg)] shadow-sm">
        <button
          type="button"
          aria-expanded={isExpanded}
          aria-controls={`ppfb-${section}-content`}
          onClick={() => setExpanded(!isExpanded)}
          className="flex w-full items-center justify-between gap-3 border-b border-[var(--border-color)] px-4 py-4 text-left hover:bg-[var(--selected-bg)] sm:px-5"
        >
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
              <Icon size={23} strokeWidth={1.9} />
            </span>
            <div className="min-w-0">
              <h3 className="truncate text-[.98rem] font-extrabold text-[var(--text-color)]">{sectionTitle}</h3>
              <p className="mt-0.5 text-xs text-[var(--text-color)] opacity-70">
                {isTemplate ? "County and city permit applications" : "Documents associated with your company"}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-3">
            <span className="rounded-full bg-[var(--selected-bg)] px-3 py-1 text-xs font-bold text-[var(--text-color)]">
              {countFiles(node)} files
            </span>
            {isExpanded ? <ChevronDown size={19} className="text-blue-600" /> : <ChevronRight size={19} className="text-blue-600" />}
          </div>
        </button>
        {isExpanded && (
          <div id={`ppfb-${section}-content`} className="min-w-0 p-3 sm:p-4">
            <FolderTree
              // Remount after filters change so clearing filters truly resets
              // auto-expanded folders to their default state.
              key={`${section}:${selectedCounty}:${selectedCity}`}
              root={node}
              variant="popup"
              mode={mode}
              expandedPaths={expandedPaths}
              selectedFiles={selectedFiles}
              onToggleFile={toggleFileSelection}
              onSelectFolder={(path) => {
                if (mode === "master") {
                  setActiveTree(section);
                  if (section === "templates" || path !== node.fullPath) setCurrentPath(path);
                }
              }}
              currentPath={currentPath}
            />
          </div>
        )}
      </section>
    );
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#07162d]/60 p-2 backdrop-blur-[3px] sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={mode === "master" ? "Manage document library" : "Select job documents"}
        className="flex h-[min(92dvh,57rem)] w-[min(97vw,89rem)] min-w-0 flex-col overflow-hidden rounded-2xl border border-[var(--border-color)] bg-[var(--card-bg)] shadow-2xl"
      >
        {/* HEADER */}
        <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-[var(--border-color)] px-4 py-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
              <FileText size={26} />
            </span>
            <div className="min-w-0">
              <h2 className="text-lg font-extrabold text-[var(--text-color)] sm:text-xl">
                {mode === "master" ? "Document Library" : "Add Job Documents"}
              </h2>
              <p className="text-xs leading-5 text-[var(--text-color)] opacity-75 sm:text-sm">
                {mode === "master"
                  ? "Browse and manage the documents in your library."
                  : "Select one or more permit forms or company documents for this job."}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => void load()} title="Refresh folders" aria-label="Refresh folders"
              className="grid h-10 w-10 place-items-center rounded-xl border border-[var(--border-color)] text-blue-600 hover:bg-[var(--selected-bg)]">
              <RefreshCw size={19} />
            </button>
            <button type="button" onClick={onClose} title="Close" aria-label="Close document browser"
              className="grid h-10 w-10 place-items-center rounded-xl border border-[var(--border-color)] text-[var(--text-color)] hover:bg-[var(--selected-bg)]">
              <X size={20} />
            </button>
          </div>
        </header>

        {/* FILTERS */}
        <div className="shrink-0 border-b border-[var(--border-color)] bg-[var(--selected-bg)] px-4 py-4 sm:px-6">
          <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
            <label className="flex min-w-0 flex-col gap-1.5 text-xs font-bold text-[var(--text-color)]">
              <span className="inline-flex items-center gap-2"><MapPin size={15} className="text-blue-600" /> County</span>
              <select value={selectedCounty} onChange={(event) => handleCountyChange(event.target.value)}
                className="h-11 w-full min-w-0 rounded-xl border border-[var(--border-color)] bg-[var(--card-bg)] px-3 text-sm text-[var(--text-color)] outline-none focus:border-blue-500">
                <option value="">All Counties</option>
                {counties.map((county) => <option key={county} value={county}>{county}</option>)}
              </select>
            </label>
            <label className="flex min-w-0 flex-col gap-1.5 text-xs font-bold text-[var(--text-color)]">
              <span className="inline-flex items-center gap-2"><Search size={15} className="text-blue-600" /> City</span>
              <select value={selectedCity} onChange={(event) => handleCityChange(event.target.value)} disabled={!selectedCounty}
                className="h-11 w-full min-w-0 rounded-xl border border-[var(--border-color)] bg-[var(--card-bg)] px-3 text-sm text-[var(--text-color)] outline-none focus:border-blue-500 disabled:opacity-50">
                <option value="">All Cities</option>
                {cities.map((city) => <option key={city} value={city}>{city}</option>)}
              </select>
            </label>
            <button type="button" onClick={clearFilters} disabled={!selectedCounty && !selectedCity}
              className="h-11 rounded-xl border border-[var(--border-color)] bg-[var(--card-bg)] px-4 text-sm font-bold text-[var(--text-color)] hover:bg-blue-50 disabled:opacity-50">
              Clear Filters
            </button>
          </div>
          {filtersComplete && (
            <div role="status" className="mt-3 inline-flex flex-wrap items-center gap-2 rounded-lg bg-blue-100 px-3 py-2 text-xs font-semibold text-blue-800">
              <Check size={16} /> {selectedCounty} County · {selectedCity} · Matching templates and company documents expanded
            </div>
          )}
        </div>

        {/* MASTER TOOLS */}
        {canManageMaster && (
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-[var(--border-color)] px-4 py-3 sm:px-6">
            <div className="inline-flex flex-wrap gap-1 rounded-xl bg-[var(--selected-bg)] p-1">
              {(["root", "templates", "companies"] as const).map((choice) => (
                <button key={choice} type="button" onClick={() => {
                  setActiveTree(choice);
                  if (choice === "templates") setTemplatesExpanded(true);
                  if (choice === "companies") setCompaniesExpanded(true);
                }}
                  className={`rounded-lg px-4 py-2 text-sm font-bold ${activeTree === choice ? "bg-blue-600 text-white" : "text-[var(--text-color)] hover:bg-[var(--card-bg)]"}`}>
                  {choice === "root" ? "All" : choice === "templates" ? "Templates" : "Companies"}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className={`inline-flex items-center gap-2 rounded-lg border border-blue-600 px-3 py-2 text-sm font-bold text-blue-600 ${activeTree === "root" ? "cursor-not-allowed opacity-50" : "cursor-pointer hover:bg-blue-50"}`}>
                <Upload size={16} /> Upload PDF
                <input type="file" accept="application/pdf" multiple className="sr-only" disabled={activeTree === "root"}
                  onChange={(event) => {
                    const files = Array.from(event.target.files ?? []);
                    if (files.length) void handleUpload(files);
                    event.target.value = "";
                  }} />
              </label>
              <button type="button" disabled={activeTree !== "templates"}
                onClick={() => {
                  const name = window.prompt("Folder name?");
                  if (name?.trim()) void createFolder(name.trim());
                }}
                className="inline-flex items-center gap-2 rounded-lg border border-blue-600 px-3 py-2 text-sm font-bold text-blue-600 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-50">
                <Plus size={16} /> New Folder
              </button>
            </div>
          </div>
        )}

        {/* DOCUMENT TREE */}
        <main className="min-h-0 flex-1 space-y-4 overflow-y-auto bg-[var(--selected-bg)] px-3 py-4 sm:px-6">
          {loadError && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{loadError}</p>}
          {loading || !filtered ? (
            <div className="flex min-h-48 items-center justify-center text-sm text-[var(--text-color)] opacity-70">Loading document folders…</div>
          ) : (
            <>
              {showTemplates && renderTreeSection("templates", filtered.tree.templates, templatesExpanded, setTemplatesExpanded)}
              {showCompanies && renderTreeSection("companies", filtered.tree.companies, companiesExpanded, setCompaniesExpanded)}
            </>
          )}
        </main>

        {/* SELECTION SUMMARY */}
        <footer className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-[var(--border-color)] bg-[var(--card-bg)] px-4 py-3 sm:px-6">
          <span className="flex items-center gap-2 text-sm font-semibold text-[var(--text-color)]">
            <span className="grid h-8 min-w-8 place-items-center rounded-full bg-blue-100 px-1 text-blue-700">{selectedFiles.length}</span>
            {selectedFiles.length === 1 ? "document selected" : "documents selected"}
          </span>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={onClose}
              className="rounded-xl border border-[var(--border-color)] px-4 py-2.5 text-sm font-bold text-[var(--text-color)] hover:bg-[var(--selected-bg)]">Cancel</button>
            <button type="button" disabled={selectedFiles.length === 0}
              onClick={() => {
                onSelectFile(selectedFiles.map((file) => file.path.replace(/\\/g, "/")));
                onClose();
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50">
              <Check size={18} /> Add Selected ({selectedFiles.length})
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
