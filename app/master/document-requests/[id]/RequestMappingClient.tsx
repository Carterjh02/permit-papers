"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, FileText, Save } from "lucide-react";
import type { DocumentMapping } from "@/lib/documents/excel";
import { documentApprovalBlockers } from "@/lib/documents/approval";

type Cell = { address: string; target: string; text: string; formula: boolean };
type Sheet = { name: string; state: string; rowCount: number; columnCount: number; truncated: boolean; mergedRanges: string[]; cells: Cell[][] };
type RequestData = { id: string; name: string; company: { name: string }; submittedByName: string; origin: string; description: string; instructions: string; documentFormat: string; status: string; fee: string | null; paymentStatus: string; reviewNote: string; mappings: DocumentMapping[] };
type Data = { request: RequestData; worksheets: Sheet[]; fields: string[]; keys: string[]; jobs: { id: string; jobNumber: number; customerName: string | null }[]; tested: boolean };
type Target = { address: string; range: string; text: string; formula: boolean };
const input = "mt-mapping-input";
const primary = "mt-primary-button disabled:opacity-50 disabled:cursor-not-allowed";
const secondary = "mt-outline-button disabled:opacity-50 disabled:cursor-not-allowed";
const PAGE_SIZE = 25;
function mappingId(row: DocumentMapping) { return row.targetType === "cell" ? JSON.stringify([row.worksheet, row.cell]) : row.field; }
function cellId(worksheet: string, cell: string) { return JSON.stringify([worksheet, cell]); }
function label(value: string) { return value.toLowerCase().replace(/_/g, " ").replace(/^./, c => c.toUpperCase()); }
function position(address: string): [number, number] | null {
  const match = /^([A-Z]{1,3})([1-9]\d{0,6})$/.exec(address);
  if (!match) return null;
  const col = [...match[1]].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0), row = Number(match[2]);
  return row <= 1048576 && col <= 16384 ? [row, col] : null;
}
function mergedTarget(sheet: Sheet, address: string) {
  const point = position(address);
  if (!point) return address;
  for (const range of sheet.mergedRanges ?? []) {
    const [start, end] = range.split(":");
    const a = position(start), b = position(end ?? start);
    if (a && b && point[0] >= a[0] && point[0] <= b[0] && point[1] >= a[1] && point[1] <= b[1]) return start;
  }
  return address;
}
function rangeFor(sheet: Sheet, address: string) {
  return (sheet.mergedRanges ?? []).find(range => range.split(":")[0] === address) ?? address;
}
function Options({ keys, current }: { keys: string[]; current?: string }) {
  return <><option value="">Not mapped</option>{current && !keys.includes(current) && <option value={current}>{current} (existing)</option>}{keys.map(k => <option key={k} value={k}>{k}</option>)}</>;
}

export default function RequestMappingClient({ id }: { id: string }) {
  const router = useRouter();
  const api = `/api/document-requests/${id}`;
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState(""), [notice, setNotice] = useState(""), [busy, setBusy] = useState(false);
  const [maps, setMaps] = useState<DocumentMapping[]>([]), [sheetName, setSheetName] = useState(""), [jobId, setJobId] = useState("");
  const [dirty, setDirty] = useState(false), [reviewDirty, setReviewDirty] = useState(false);
  const [query, setQuery] = useState(""), [onlyMapped, setOnlyMapped] = useState(false), [page, setPage] = useState(0);
  const [address, setAddress] = useState(""), [manualKey, setManualKey] = useState("");
  const load = useCallback(async () => {
    const res = await fetch(api, { cache: "no-store" });
    const value: Data & { error?: string } = await res.json();
    if (!res.ok) throw new Error(value.error ?? "Could not load document.");
    setData(value); setMaps(value.request.mappings);
    setSheetName(s => value.worksheets.some(w => w.name === s) ? s : value.worksheets[0]?.name ?? "");
    setDirty(false); setReviewDirty(false);
  }, [api]);
  useEffect(() => { const timer=window.setTimeout(()=>void load().catch(e => setError(e instanceof Error ? e.message : "Could not load document.")),0);return()=>window.clearTimeout(timer); }, [load]);

  const sheet = data?.worksheets.find(s => s.name === sheetName);
  const mappingById = useMemo(() => new Map(maps.map(m => [mappingId(m), m])), [maps]);
  const targets = useMemo(() => {
    if (!sheet) return [];
    const result = new Map<string, Target>();
    for (const row of sheet.cells) for (const c of row) {
      if (!result.has(c.target) || c.address === c.target) result.set(c.target, { address: c.target, range: rangeFor(sheet, c.target), text: c.text, formula: c.formula });
    }
    // Existing mappings outside the inspection window must remain editable.
    for (const m of maps) if (m.targetType === "cell" && m.worksheet === sheet.name && !result.has(m.cell)) {
      result.set(m.cell, { address: m.cell, range: rangeFor(sheet, m.cell), text: "Outside preview", formula: false });
    }
    return [...result.values()].sort((a, b) => { const x = position(a.address), y = position(b.address); return x && y ? x[0] - y[0] || x[1] - y[1] : a.address.localeCompare(b.address); });
  }, [sheet, maps]);
  const filtered = useMemo(() => {
    if (!sheet) return [];
    const search = query.trim().toLowerCase().replace(/\$/g, "");
    const exact = position(search.toUpperCase()) ? mergedTarget(sheet, search.toUpperCase()) : null;
    return targets.filter(t => {
      const mapped = mappingById.get(cellId(sheet.name, t.address));
      return (!onlyMapped || Boolean(mapped)) && (!search || t.address === exact || [t.address, t.range, t.text, mapped?.canonicalKey ?? ""].some(v => v.toLowerCase().includes(search)));
    });
  }, [sheet, targets, query, onlyMapped, mappingById]);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const activePage = Math.min(page, pages - 1);

  async function call(body: object) {
    setBusy(true); setError(""); setNotice("");
    try {
      const res = await fetch(api, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error);
      await load(); router.refresh();
      setNotice("action" in body && body.action === "test" ? "Test generated. Download and inspect it before approving." : "action" in body && body.action === "approve" ? "Document approved and available for eligible company jobs." : "Changes saved.");
    } catch (e) { setError(e instanceof Error ? e.message : "Operation failed."); }
    finally { setBusy(false); }
  }
  async function download(mode: string) {
    setError("");
    try {
      const res = await fetch(`${api}?mode=${mode}`, { cache: "no-store" });
      const result = await res.json(); if (!res.ok) throw new Error(result.error);
      window.location.assign(result.url);
    } catch (e) { setError(e instanceof Error ? e.message : "Download failed."); }
  }
  async function replace(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!window.confirm("Replace the mapping candidate? This clears mappings and test results, but retains the original upload.")) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const res = await fetch(api, { method: "PUT", body: new FormData(e.currentTarget) });
      const result = await res.json(); if (!res.ok) throw new Error(result.error);
      await load(); setAddress(""); setManualKey(""); setQuery(""); setPage(0); setNotice("Replacement uploaded."); router.refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "Replacement failed."); }
    finally { setBusy(false); }
  }
  function assign(mapping: DocumentMapping) {
    const id = mappingId(mapping);
    if (mappingById.get(id)?.canonicalKey === mapping.canonicalKey) return;
    setMaps(old => [...old.filter(m => mappingId(m) !== id), mapping]); setDirty(true);
  }
  function remove(id: string) { if (mappingById.has(id)) { setMaps(old => old.filter(m => mappingId(m) !== id)); setDirty(true); } }
  function assignManual(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); if (!sheet || !manualKey) return;
    const raw = address.trim().toUpperCase().replace(/\$/g, "");
    const isRange = raw.includes(":");
    if (isRange && !(sheet.mergedRanges ?? []).includes(raw)) { setError("Enter one cell or an existing merged range, for example C3:H3. Non-merged ranges must be mapped cell by cell."); return; }
    const single = raw.split(":")[0];
    if (!position(single)) { setError("Enter a valid Excel cell address, for example C3."); return; }
    const target = mergedTarget(sheet, single);
    if (targets.find(t => t.address === target)?.formula) { setError("Formula cells cannot be overwritten."); return; }
    assign({ targetType: "cell", worksheet: sheet.name, cell: target, canonicalKey: manualKey });
    setError(""); setAddress(""); setManualKey(""); setOnlyMapped(true); setQuery(""); setPage(0);
  }

  if (!data) return <div className="p-6"><Link href="/master/document-requests">Back to requests</Link><p role="status">{error || "Loading document…"}</p></div>;
  const r = data.request, closed = ["APPROVED", "CANCELLED", "REJECTED"].includes(r.status);
  const locked = busy || closed || reviewDirty;
  const blockers = documentApprovalBlockers({ status: r.status, paymentStatus: r.paymentStatus, tested: data.tested && !dirty });
  if (dirty) blockers.unshift("Save your mapping changes first.");
  if (reviewDirty) blockers.unshift("Save your review and payment changes first.");

  return <div className="mt-page space-y-4">
    <section className="master-hero mt-hero"><div className="master-hero-content mt-hero-layout"><div><p className="master-eyebrow">Document Requests</p><h1>{r.name}</h1><p>{r.company.name} · {r.documentFormat} · {label(r.status)}</p><span className="master-hero-underline" aria-hidden="true" /></div><Link href="/master/document-requests" className="mt-outline-button"><ArrowLeft size={18} /> Back to requests</Link></div></section>
    {error && <p role="alert" className="rounded border border-red-400 p-3 text-red-600">{error}</p>}
    {notice && <p role="status" className="rounded border border-green-300 p-3 text-green-700">{notice}</p>}
    <section className="mt-section space-y-3"><h2 className="text-lg font-bold">Document details</h2><p className="text-sm">Submitted by {r.submittedByName} ({r.origin === "MASTER" ? "direct upload" : "company request"})</p>{r.description && <p className="whitespace-pre-wrap">{r.description}</p>}{r.instructions && <p className="whitespace-pre-wrap">{r.instructions}</p>}
      <div className="flex flex-wrap gap-2"><button type="button" className={secondary} onClick={() => void download("original")}>Download original</button><button type="button" className={secondary} onClick={() => void download("candidate")}>Download mapping candidate</button></div>
      {!closed && <form onSubmit={replace} className="flex flex-wrap items-end gap-3"><label className="text-sm">Externally prepared replacement<input className={`${input} block`} type="file" name="file" required accept={r.documentFormat === "PDF" ? ".pdf" : ".xlsx"} disabled={busy || dirty || reviewDirty} /></label><button className={secondary} disabled={busy || dirty || reviewDirty}>Upload replacement</button></form>}
    </section>
    {!closed && <form key={`${r.status}-${r.paymentStatus}-${r.fee}-${r.reviewNote}`} className="mt-section space-y-3" onChange={() => setReviewDirty(true)} onSubmit={e => { e.preventDefault(); const f = new FormData(e.currentTarget); void call({ action: "review", status: f.get("status"), fee: f.get("fee"), paymentStatus: f.get("paymentStatus"), reviewNote: f.get("reviewNote") }); }}>
      <h2 className="text-lg font-bold">Review and payment</h2>{dirty && <p className="text-sm">Save mapping changes before editing the review.</p>}<div className="grid gap-3 sm:grid-cols-3"><label className="text-sm">Status<select name="status" className={input} defaultValue={r.status} disabled={busy || dirty}>{["SUBMITTED", "UNDER_REVIEW", "AWAITING_INFORMATION", "MAPPING", "READY_FOR_TESTING", "REJECTED"].map(s => <option key={s} value={s}>{label(s)}</option>)}</select></label><label className="text-sm">Mapping fee ($)<input name="fee" className={input} type="number" min="0" step="0.01" defaultValue={r.fee ?? ""} disabled={busy || dirty} /></label><label className="text-sm">Payment<select name="paymentStatus" className={input} defaultValue={r.paymentStatus} disabled={busy || dirty}>{["UNPAID", "PAID", "WAIVED"].map(s => <option key={s} value={s}>{label(s)}</option>)}</select></label></div>
      <label className="block text-sm">Review notes / information requested<textarea name="reviewNote" className={input} defaultValue={r.reviewNote} disabled={busy || dirty} /></label><button className={primary} disabled={busy || dirty}>Save review{reviewDirty ? " (unsaved changes)" : ""}</button>
    </form>}
    <section className="mt-section mt-mapping-card space-y-4"><div className="mt-section-head"><div className="mt-section-heading"><span className="mt-section-icon"><FileText size={23} /></span><div><h2>{r.documentFormat === "XLSX" ? "Excel cell mapping" : "PDF field mapping"}</h2><p>Download the candidate to inspect it, then select canonical keys from the dropdowns.</p></div></div><span className="mt-folder-count">{maps.length} mapped</span></div>{reviewDirty && <p className="text-sm">Save review changes before editing mappings.</p>}
      {r.documentFormat === "XLSX" && sheet && <>
        <div className="grid items-end gap-3 md:grid-cols-3"><label className="text-sm">Worksheet<select value={sheetName} className={input} onChange={e => { setSheetName(e.target.value); setQuery(""); setPage(0); setAddress(""); setManualKey(""); }}>{data.worksheets.map(s => <option key={s.name} value={s.name}>{s.name}{s.state !== "visible" ? ` (${s.state})` : ""}</option>)}</select></label><label className="text-sm">Find a cell, range or value<input className={input} placeholder="C3, C3:H3, customer…" value={query} onChange={e => { setQuery(e.target.value); setPage(0); }} /></label><label className="flex items-center gap-2 py-2 text-sm"><input type="checkbox" checked={onlyMapped} onChange={e => { setOnlyMapped(e.target.checked); setPage(0); }} /> Show mapped cells only</label></div>
        <p className="text-sm">Merged ranges are listed once and mapped to their top-left cell. Formula cells are protected. {sheet.truncated && "The detected list is limited to 120 rows and 60 columns. Use the manual address option below for other cells."}</p>
        <div className="mt-table-scroll"><table className="mt-mapping-table"><thead><tr><th scope="col">Cell / merged range</th><th scope="col">Current value</th><th scope="col">Map to</th></tr></thead><tbody>
          {filtered.slice(activePage * PAGE_SIZE, (activePage + 1) * PAGE_SIZE).map(t => { const mid = cellId(sheet.name, t.address), current = mappingById.get(mid)?.canonicalKey ?? ""; return <tr key={mid}><td className="font-mono">{t.range}{t.range !== t.address && <span className="block text-xs opacity-70">Target: {t.address}</span>}</td><td className="max-w-xs whitespace-pre-wrap">{t.text || <span className="opacity-50">Empty</span>}{t.formula && <span className="block text-xs font-semibold">Formula (protected)</span>}</td><td><select aria-label={`Map ${sheet.name}!${t.address}`} className={input} value={current} disabled={locked || t.formula} onChange={e => e.target.value ? assign({ targetType: "cell", worksheet: sheet.name, cell: t.address, canonicalKey: e.target.value }) : remove(mid)}><Options keys={data.keys} current={current} /></select></td></tr>; })}
          {!filtered.length && <tr><td colSpan={3}>No matching cells. Clear the search or mapped-only filter.</td></tr>}
        </tbody></table></div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm"><span>{filtered.length ? `${activePage * PAGE_SIZE + 1}–${Math.min(filtered.length, (activePage + 1) * PAGE_SIZE)}` : "0"} of {filtered.length} cells</span><div className="flex items-center gap-2"><button type="button" className={secondary} disabled={activePage === 0} onClick={() => setPage(activePage - 1)}>Previous</button><span>{activePage + 1} / {pages}</span><button type="button" className={secondary} disabled={activePage + 1 >= pages} onClick={() => setPage(activePage + 1)}>Next</button></div></div>
        {!closed && <form onSubmit={assignManual} className="space-y-2 rounded-lg border p-3"><h3 className="font-semibold">Map a specific cell</h3><div className="grid items-end gap-3 md:grid-cols-[1fr_2fr_auto]"><label className="text-sm">Cell or merged range<input className={input} placeholder="C3 or C3:H3" value={address} onChange={e => setAddress(e.target.value.toUpperCase())} disabled={locked} /></label><label className="text-sm">Map to<select className={input} value={manualKey} onChange={e => setManualKey(e.target.value)} disabled={locked}><Options keys={data.keys} /></select></label><button className={secondary} disabled={locked || !address.trim() || !manualKey}>Add / update mapping</button></div></form>}
      </>}
      {r.documentFormat === "PDF" && <><div className="mt-table-scroll"><table className="mt-mapping-table"><thead><tr><th scope="col">PDF field name</th><th scope="col">Map to</th></tr></thead><tbody>{data.fields.map(field => { const current = mappingById.get(field)?.canonicalKey ?? ""; return <tr key={field}><td className="font-mono">{field}</td><td><select aria-label={`Map ${field}`} disabled={locked} className={input} value={current} onChange={e => e.target.value ? assign({ targetType: "pdfField", field, canonicalKey: e.target.value }) : remove(field)}><Options keys={data.keys} current={current} /></select></td></tr>; })}{!data.fields.length && <tr><td colSpan={2}>No fillable PDF fields detected.</td></tr>}</tbody></table></div><p className="text-sm">Unmapped fields with existing canonical names retain automatic PDF mapping.</p></>}
      <div className="space-y-2"><h3 className="font-bold">Assigned mappings ({maps.length})</h3>{!maps.length && <p className="text-sm opacity-70">No manual mappings assigned.</p>}<div className="max-h-72 overflow-auto"><table className="mt-mapping-table"><tbody>{maps.map(m => <tr key={mappingId(m)}><td className="font-mono">{m.targetType === "cell" ? `${m.worksheet}!${m.cell}` : m.field}</td><td><select aria-label={`Update mapping for ${mappingId(m)}`} className={input} disabled={locked} value={m.canonicalKey} onChange={e => e.target.value ? assign({ ...m, canonicalKey: e.target.value }) : remove(mappingId(m))}><Options keys={data.keys} current={m.canonicalKey} /></select></td>{!closed && <td><button type="button" className="text-red-600 disabled:opacity-50" disabled={locked} onClick={() => remove(mappingId(m))}>Remove</button></td>}</tr>)}</tbody></table></div></div>
      {!closed && <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm">{dirty ? "Unsaved mapping changes. A changed mapping requires a new test." : "Mappings are saved."}</p><button type="button" className={primary} disabled={busy || !dirty || reviewDirty} onClick={() => void call({ action: "map", mappings: maps })}><Save size={18} /> Save mappings</button></div>}
    </section>
    <section className="mt-section space-y-3"><h2 className="text-lg font-bold">Test and approve</h2>{!closed ? <>
      <label className="block max-w-lg text-sm">Test data<select value={jobId} onChange={e => setJobId(e.target.value)} className={input} disabled={busy}><option value="">Synthetic sample data</option>{data.jobs.map(j => <option key={j.id} value={j.id}>Job {j.jobNumber}: {j.customerName ?? "Unnamed"}</option>)}</select></label>
      <div className="flex flex-wrap gap-3"><button type="button" className={primary} disabled={busy || dirty || reviewDirty} onClick={() => void call({ action: "test", jobId })}>Generate test document</button>{data.tested && !dirty && <button type="button" className={secondary} onClick={() => void download("test")}>Download test output</button>}<button type="button" className="rounded-md bg-green-700 px-4 py-2 font-semibold text-white disabled:opacity-50 disabled:cursor-not-allowed" disabled={busy || blockers.length > 0} onClick={() => { if (window.confirm("Approve this tested version for company jobs?")) void call({ action: "approve" }); }}>Approve document</button></div>
      <div role="status" className="rounded-lg border p-3 text-sm"><p className="font-semibold">{blockers.length ? "Approval requirements" : "Ready to approve"}</p>{blockers.length ? <ul className="list-disc pl-5">{blockers.map(reason => <li key={reason}>{reason}</li>)}</ul> : <p>Current test is available and payment is paid or waived. Inspect the test output, then approve.</p>}</div>
    </> : <p>This request is {label(r.status).toLowerCase()}. {r.status === "APPROVED" && "Its approved version is available for eligible company jobs."}</p>}</section>
  </div>;
}
