"use client";

import { useEffect, useRef, useState } from "react";
import { FileText, ExternalLink, Download, FolderOpen } from "lucide-react";

interface PreviewDocument { id: string; name: string; url: string; downloadUrl: string; format: string }

export default function PreviewDocumentsClient({ documents, jobId }: { documents: PreviewDocument[]; jobId: string }) {
  const [selectedId, setSelectedId] = useState<string | null>(documents[0]?.id ?? null);
  const selected = documents.find((document) => document.id === selectedId) ?? documents[0];

  const frame = useRef<HTMLIFrameElement>(null);
  const dirty = useRef(false);
  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.origin === window.location.origin && event.source === frame.current?.contentWindow && event.data?.type === "permitpapers-workbook-dirty") dirty.current = event.data.dirty === true;
    };
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, []);
  function selectDocument(id: string) {
    if (id === selected?.id) return;
    if (dirty.current && !window.confirm("Discard unsaved workbook edits and switch documents?")) return;
    dirty.current = false;
    setSelectedId(id);
  }
  const workbookUrl = selected?.format === "XLSX" ? `/workbook-preview/${encodeURIComponent(jobId)}/${encodeURIComponent(selected.id)}` : null;

  return (
    <div className="pp-preview-columns">
      <aside className="pp-job-card pp-preview-document-nav">
        <h2 className="pp-preview-nav-title"><FileText size={22}/> Documents ({documents.length})</h2>
        <div className="pp-preview-document-buttons">
          {documents.map((document) => (
            <button key={document.id} type="button"
              aria-pressed={selected?.id === document.id}
              className={selected?.id === document.id ? "pp-preview-item is-active" : "pp-preview-item"}
              onClick={() => selectDocument(document.id)}>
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
                <a className="pp-btn-outline" href={workbookUrl ?? selected.url} target="_blank" rel="noopener noreferrer"><ExternalLink size={17}/> Open</a>
                <a className="pp-btn-primary" href={selected.downloadUrl} target="_blank" rel="noopener noreferrer"><Download size={17}/> Download</a>
              </div>
            </div>
            {workbookUrl ? <>
              <iframe ref={frame} key={selected.id} src={workbookUrl} title={`Edit ${selected.name}`} className="pp-preview-pdf-frame" />
              <p className="pp-preview-help">Use the workbook editor to change cell values and save a local copy. The generated original in PermitPapers stays unchanged.</p>
            </> : <>
            <iframe
              key={selected.id}
              src={selected.url}
              title={`Preview ${selected.name}`}
              className="pp-preview-pdf-frame"
            />
            <p className="pp-preview-help">You can scroll and use the browser PDF viewer controls. Changes made in the browser are not saved back to PermitPapers.</p>
            </>}
          </>
        ) : (
          <div className="pp-empty-documents"><FolderOpen size={48}/><h3>No documents available</h3><p>Generate previews from the job editor to see them here.</p></div>
        )}
      </section>
    </div>
  );
}
