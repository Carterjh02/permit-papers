"use client";

import { useState } from "react";
import { FileText, ExternalLink, Download, FolderOpen } from "lucide-react";

interface PreviewDocument { id: string; name: string; url: string }

export default function PreviewDocumentsClient({ documents }: { documents: PreviewDocument[] }) {
  const [selectedId, setSelectedId] = useState<string | null>(documents[0]?.id ?? null);
  const selected = documents.find((document) => document.id === selectedId) ?? documents[0];

  return (
    <div className="pp-preview-columns">
      <aside className="pp-job-card pp-preview-document-nav">
        <h2 className="pp-preview-nav-title"><FileText size={22}/> Documents ({documents.length})</h2>
        <div className="pp-preview-document-buttons">
          {documents.map((document) => (
            <button key={document.id} type="button"
              aria-pressed={selected?.id === document.id}
              className={selected?.id === document.id ? "pp-preview-item is-active" : "pp-preview-item"}
              onClick={() => setSelectedId(document.id)}>
              <FileText size={23} className="pp-pdf-icon" />
              <span>{document.name}</span>
            </button>
          ))}
          {documents.length === 0 && (
            <div className="pp-empty-documents"><FolderOpen size={42}/><p>No generated documents available.</p></div>
          )}
        </div>
        <div className="pp-preview-nav-note">To add documents, return to the job and select Add Document.</div>
      </aside>
      <section className="pp-job-card pp-preview-viewer-card">
        {selected ? (
          <>
            <div className="pp-preview-toolbar">
              <h2><FileText className="pp-pdf-icon" size={27} /><span>{selected.name}</span></h2>
              <div className="pp-preview-actions">
                <a className="pp-btn-outline" href={selected.url} target="_blank" rel="noopener noreferrer"><ExternalLink size={17}/> Open</a>
                <a className="pp-btn-primary" href={selected.url} target="_blank" rel="noopener noreferrer"><Download size={17}/> Download</a>
              </div>
            </div>
            <iframe
              key={selected.id}
              src={selected.url}
              title={`Preview ${selected.name}`}
              className="pp-preview-pdf-frame"
            />
            <p className="pp-preview-help">You can scroll and use the browser PDF viewer controls. Changes made in the browser are not saved back to PermitPapers.</p>
          </>
        ) : (
          <div className="pp-empty-documents"><FolderOpen size={48}/><h3>No documents available</h3><p>Generate previews from the job editor to see them here.</p></div>
        )}
      </section>
    </div>
  );
}
