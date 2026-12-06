"use client";

import { useEffect, useState, useRef, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, FileText, Save } from "lucide-react";

type TemplateData = { id: string; path: string; name: string; fields: string[]; keys: string[]; mappings: Record<string, string> };

async function requestJson(url: string, body: unknown, signal?: AbortSignal) {
  const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal, cache: "no-store" });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) throw new Error(result?.error ?? `Request failed (HTTP ${response.status}).`);
  return result;
}

export default function BatchMappingClient() {
  const [templateData, setTemplateData] = useState<TemplateData[]>([]);
  const [versionLinks, setVersionLinks] = useState<{id: string; name: string}[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const saveLock = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const params = new URLSearchParams(window.location.search);
        const selection = params.get("selection");
        const raw = params.get("paths");
        const values: unknown = selection ? JSON.parse(selection) : raw?.split(",").map(path => decodeURIComponent(path.trim()));
        if (!Array.isArray(values) || !values.length || !values.every(path => typeof path === "string" && path.length > 0)) throw new Error("No valid template paths were provided.");
        for (const path of new Set<string>(values)) {
          if (controller.signal.aborted) return;
          try {
            const result = await requestJson("/api/forms/templates/resolve", { path }, controller.signal);
            if (result.requestId) { if (!controller.signal.aborted) setVersionLinks(previous => [...previous, {id: result.requestId, name: result.name}]); continue; }
            if (!controller.signal.aborted) setTemplateData(previous => previous.some(item => item.id === result.template.id) ? previous : [...previous, result.template]);
          } catch (error) {
            if (!controller.signal.aborted) { setLoadFailed(true); setErrors(previous => [...previous, `${path}: ${String(error)}`]); }
          }
        }
      } catch (error) {
        if (!controller.signal.aborted) setErrors([String(error)]);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, []);

  async function saveMappings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saveLock.current || loading) return;
    const form = new FormData(event.currentTarget);
    saveLock.current = true;
    setSaving(true);
    const failures: string[] = [];
    try {
      for (const template of templateData) {
        try {
          await requestJson(`/api/forms/templates/${encodeURIComponent(template.id)}/mappings`, {
            mappings: template.fields.map(field => ({ pdfFieldName: field, mappedTo: String(form.get(`map_${template.id}_${field}`) ?? "") })),
          });
        } catch (error) { failures.push(`${template.name}: ${String(error)}`); }
      }
      if (failures.length) setErrors(previous => [...previous, ...failures]);
      else if (!loadFailed) window.location.assign("/master/templates");
      else setErrors(previous => [...previous, "Loaded templates saved. Resolve the remaining errors before leaving."]);
    } finally { saveLock.current = false; setSaving(false); }
  }

  return (
    <div className="mt-page">
      <section className="master-hero mt-hero">
        <div className="master-hero-content mt-hero-layout">
          <div>
            <p className="master-eyebrow">Templates</p>
            <h1>Batch Template Mapping</h1>
            <p>Review fields and map your uploaded templates in one place.</p>
            <span className="master-hero-underline" aria-hidden="true" />
          </div>
          <Link href="/master/templates" className="mt-outline-button mt-back-button">
            <ArrowLeft size={18} /> Back to Templates
          </Link>
        </div>
      </section>

      {loading && <p role="status" className="p-4">Loading templates…</p>}
      {errors.length > 0 && <div role="alert" className="p-4 text-red-600">{errors.map((error, index) => <p key={index}>{error}</p>)}<button type="button" className="mt-outline-button" onClick={() => window.location.reload()}>Reload templates</button></div>}
      {versionLinks.length > 0 && <div className="p-4">{versionLinks.map(v => <p key={v.id}><Link className="text-blue-600 underline" href={`/master/document-requests/${v.id}`}>{v.name} (approved version; inspect mappings or submit a revision)</Link></p>)}</div>}
      <form onSubmit={saveMappings} className="mt-content mt-mapping-form">
        <p className="mt-mapping-instructions">
          Map all uploaded templates in one batch. When finished, click
          <strong> Save All Mappings</strong>.
        </p>

        {templateData.map((template) => (
          <section key={template.id} className="mt-section mt-mapping-card">
            <div className="mt-section-head">
              <div className="mt-section-heading">
                <span className="mt-section-icon"><FileText size={23} /></span>
                <div>
                  <h2>{template.name}</h2>
                  <p className="mt-path-label">{template.path}</p>
                </div>
              </div>
              <span className="mt-folder-count">
                {template.fields.length} {template.fields.length === 1 ? "field" : "fields"}
              </span>
            </div>

            <div className="mt-mapping-fields">
              {template.fields.length === 0 ? (
                <p className="mt-mapping-empty">No fields detected in this PDF.</p>
              ) : (
                <div className="mt-table-scroll">
                  <table className="mt-mapping-table">
                    <thead>
                      <tr>
                        <th scope="col">PDF Field</th>
                        <th scope="col">Map To</th>
                      </tr>
                    </thead>
                    <tbody>
                      {template.fields.map((field) => (
                        <tr key={field}>
                          <td>{field}</td>
                          <td>
                            <select
                              aria-label={`Map ${field}`}
                              className="mt-mapping-input"
                              name={`map_${template.id}_${field}`}
                              defaultValue={Object.hasOwn(template.mappings, field) ? template.mappings[field] : ""}
                              disabled={saving || loading}
                            >
                              <option value="">Not mapped (automatic mapping if supported)</option>
                              {Object.hasOwn(template.mappings, field) && template.mappings[field] && !template.keys.includes(template.mappings[field]) && <option value={template.mappings[field]}>{template.mappings[field]} (existing)</option>}
                              {template.keys.map(key => <option key={key} value={key}>{key}</option>)}
                            </select>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>
        ))}

        <div className="mt-save-bar">
          <Link href="/master/templates" className="mt-outline-button">Cancel</Link>
          <button type="submit" disabled={loading || saving || templateData.length === 0} className="mt-primary-button">
            <Save size={18} /> {saving ? "Saving…" : "Save All Mappings"}
          </button>
        </div>
      </form>
    </div>
  );
}
