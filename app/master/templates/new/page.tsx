"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, CloudUpload, FileCheck2, FolderOpen, Layers3 } from "lucide-react";
import FolderBrowserPanel from "../../../components/FolderBrowserPanel";
import "../master-templates.css";

export default function NewTemplatePage() {
  const [showBrowser, setShowBrowser] = useState(true);

  // Keep the existing upload callback and batch-mapping workflow.
  const [uploadedPaths, setUploadedPaths] = useState<string[]>([]);

  const handleUploadComplete = (paths: string | string[]) => {
    const normalized = Array.isArray(paths) ? paths : [paths];
    setUploadedPaths((previous) => [
      ...new Set([...previous, ...normalized.filter(Boolean)]),
    ]);
  };

  const [selectedPaths, setSelectedPaths] = useState<string[] | null>(null);
  const mappingPaths = selectedPaths ?? uploadedPaths;

  const handleBatchMapping = () => {
    if (mappingPaths.length === 0) return;
    const query = new URLSearchParams({ selection: JSON.stringify(mappingPaths) });
    window.location.assign(`/master/templates/map/batch?${query}`);
  };

  return (
    <div className="mt-page">
      <section className="master-hero mt-hero">
        <div className="master-hero-content mt-hero-layout">
          <div>
            <p className="master-eyebrow">Templates</p>
            <h1>Upload New Templates</h1>
            <p>Upload documents into your template library, then map their fields.</p>
            <span className="master-hero-underline" aria-hidden="true" />
          </div>
          <Link href="/master/templates" className="mt-outline-button mt-back-button">
            <ArrowLeft size={18} aria-hidden="true" /> Back to Templates
          </Link>
        </div>
      </section>

      <div className="mt-content">
        <section className="mt-section mt-upload-section">
          <div className="mt-section-head">
            <div className="mt-section-heading">
              <span className="mt-section-icon"><CloudUpload size={25} /></span>
              <div>
                <h2>Template Library</h2>
                <p>Use the existing folder browser to create folders and upload files.</p>
              </div>
            </div>
          </div>

          <div className="mt-upload-body">
            <div className="mt-upload-instructions">
              <FolderOpen size={30} aria-hidden="true" />
              <div>
                <strong>Upload documents</strong>
                <p>Choose the Templates library and the destination folder. PDFs are validated and registered automatically.</p>
              </div>
              <button
                type="button"
                className="mt-primary-button"
                onClick={() => setShowBrowser(true)}
              >
                <CloudUpload size={18} /> Open Folder Browser
              </button>
            </div>

            <Link href="/master/document-requests" className="mt-outline-button">Upload company PDF / XLSX for approval</Link>
            {mappingPaths.length > 0 && (
              <div className="mt-upload-results" aria-live="polite">
                <div className="mt-upload-results-heading">
                  <h3>{selectedPaths ? "Selected Documents" : "Uploaded This Session"} ({mappingPaths.length})</h3>
                  <span><Layers3 size={17} /> Ready to map</span>
                </div>
                <ul>
                  {mappingPaths.map((path) => (
                    <li key={path}>
                      <FileCheck2 size={18} aria-hidden="true" />
                      <span>{path}</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-upload-results-footer">
                  <button
                    type="button"
                    onClick={handleBatchMapping}
                    className="mt-primary-button"
                  >
                    Map {selectedPaths ? "Selected" : "All"} Templates ({mappingPaths.length})
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>

      {showBrowser && (
        <FolderBrowserPanel
          mode="master"
          initialPath=""
          defaultTree="templates"
          onClose={() => setShowBrowser(false)}
          onSelectFile={(paths, bucket) => setSelectedPaths(paths.map(path => `${bucket ?? "templates"}/${path}`))}
          onUploadComplete={handleUploadComplete}
          onDeleteComplete={(paths, folder) => {
            const keep = (item: string) => !paths.some(path => folder ? item.startsWith(path + "/") : item === path);
            setUploadedPaths(previous => previous.filter(keep));
            setSelectedPaths(previous => previous?.filter(keep) ?? null);
          }}
        />
      )}
    </div>
  );
}
