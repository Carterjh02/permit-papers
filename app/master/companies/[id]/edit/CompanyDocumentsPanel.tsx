"use client";

import { useState } from "react";
import { CloudUpload, FileCheck2 } from "lucide-react";
import Link from "next/link";
import FolderBrowserPanel from "@/app/components/FolderBrowserPanel";

export default function CompanyDocumentsPanel({
  companyCode,
}: {
  companyCode: string;
}) {
  const [showBrowser, setShowBrowser] = useState(false);

  const [recentUploads, setRecentUploads] = useState<string[]>([]);

  // ============================================================
  // HANDLE UPLOADED DOCUMENTS
  // ============================================================

  function handleUploadComplete(path: string | string[]) {
    // FolderBrowserPanel may return one path or multiple paths.
    // Normalize the response to an array.

    const uploadedPaths = Array.isArray(path)
      ? path
      : [path];

    // Preserve previously uploaded files and prevent duplicates.

    setRecentUploads((previous) => {
      return [...new Set([...previous, ...uploadedPaths])];
    });
  }

  // ============================================================
  // RENDER
  // ============================================================

  return (
    <div className="mc-documents-widget">
      <Link href={`/master/document-requests?companyCode=${encodeURIComponent(companyCode)}`} className="inline-block rounded bg-blue-700 px-4 py-2 text-white">Review requests / upload company document</Link>

      {/* ======================================================
          OPEN DOCUMENT MANAGER
         ====================================================== */}

      <button
        type="button"
        className="mc-documents-open"
        onClick={() => setShowBrowser(true)}
      >
        <CloudUpload
          size={35}
          strokeWidth={1.8}
          aria-hidden="true"
        />

        <strong>
          Open company document manager
        </strong>

        <span>
          Browse existing company files
        </span>
      </button>

      {/* ======================================================
          RECENTLY UPLOADED DOCUMENTS
         ====================================================== */}

      {recentUploads.length > 0 && (
        <div
          className="mc-recent-uploads"
          aria-live="polite"
        >
          <strong>
            Uploaded during this session ({recentUploads.length})
          </strong>

          {recentUploads.map((path) => (
            <p key={path}>
              <FileCheck2 size={16} />

              {path.split("/").pop()}
            </p>
          ))}
        </div>
      )}

      {/* ======================================================
          FOLDER BROWSER
         ====================================================== */}

      {showBrowser && (
        <FolderBrowserPanel
          mode="master"
          companyCode={companyCode}
          initialPath={`${companyCode}/documents`}
          defaultTree="companies"
          onClose={() => setShowBrowser(false)}
          onUploadComplete={handleUploadComplete}
          onDeleteComplete={(paths, folder) => setRecentUploads(previous => previous.filter(item => !paths.some(path => folder ? item.startsWith(path + "/") : item === path)))}
          onSelectFile={() => {}}
        />
      )}

    </div>
  );
}