"use client";

import { useEffect, useState } from "react";
import type { PreviewCell, WorkbookEdit, WorkbookPreview, WorkbookValue } from "@/lib/documents/workbookPreviewTypes";

type SaveHandle = { createWritable(): Promise<{ write(data: Blob): Promise<void>; close(): Promise<void>; abort(): Promise<void> }> };
type Picker = (options: {suggestedName: string; types: {description: string; accept: Record<string, string[]>}[]}) => Promise<SaveHandle>;
type Kind = "text" | "number" | "boolean" | "blank";
const MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const keyFor = (sheet: string, cell: string) => JSON.stringify([sheet, cell]);
const kindOf = (value: WorkbookValue): Kind => value === null ? "blank" : typeof value === "number" ? "number" : typeof value === "boolean" ? "boolean" : "text";
const display = (value: WorkbookValue) => value === null ? "" : typeof value === "boolean" ? String(value).toUpperCase() : String(value);
function columnLabel(index: number) {
  let label = "";
  for (let n = index + 1; n; n = Math.floor((n - 1) / 26)) label = String.fromCharCode(65 + (n - 1) % 26) + label;
  return label;
}
async function loadPreview(endpoint: string, worksheet?: string) {
  const res = await fetch(endpoint + (worksheet ? `?sheet=${encodeURIComponent(worksheet)}` : ""), {cache: "no-store"});
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not load workbook.");
  return data as WorkbookPreview;
}
function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url; anchor.download = name;
  document.body.appendChild(anchor); anchor.click(); anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export default function WorkbookEditor({endpoint}: {endpoint: string}) {
  const [preview, setPreview] = useState<WorkbookPreview | null>(null);
  const [edits, setEdits] = useState<Record<string, WorkbookEdit>>({});
  const [active, setActive] = useState<PreviewCell | null>(null);
  const [value, setValue] = useState("");
  const [kind, setKind] = useState<Kind>("text");
  const [inputChanged, setInputChanged] = useState(false);
  const [lastExport, setLastExport] = useState("{}");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const count = Object.keys(edits).length;
  const busy = loading || saving;
  const unsaved = inputChanged || (count > 0 && JSON.stringify(edits) !== lastExport);
  useEffect(() => {
    let cancelled = false;
    loadPreview(endpoint).then(data => {if (!cancelled) setPreview(data);})
      .catch(err => {if (!cancelled) setError(String(err.message ?? err));})
      .finally(() => {if (!cancelled) setLoading(false);});
    return () => {cancelled = true;};
  }, [endpoint]);
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {if (unsaved) {event.preventDefault(); event.returnValue = "";}};
    if (window.parent !== window) window.parent.postMessage({type: "permitpapers-workbook-dirty", dirty: unsaved}, window.location.origin);
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);
  async function switchSheet(worksheet: string) {
    if (!preview || busy || worksheet === preview.worksheet) return;
    if (inputChanged && !window.confirm("Discard the unapplied cell value?")) return;
    setLoading(true); setError(""); setNotice("");
    try {
      const data = await loadPreview(endpoint, worksheet);
      if (data.fingerprint !== preview.fingerprint) throw new Error("Workbook has been regenerated. Reload before making further edits.");
      setPreview(data); setActive(null); setValue(""); setInputChanged(false);
    } catch (err) {setError(err instanceof Error ? err.message : String(err));}
    finally {setLoading(false);}
  }
  function choose(cell: PreviewCell) {
    if (!preview || busy) return;
    if (inputChanged && !window.confirm("Discard the unapplied cell value?")) return;
    setInputChanged(false);
    const edit = edits[keyFor(preview.worksheet, cell.address)];
    const current = edit ? edit.value : cell.value;
    setActive(cell); setKind(current === null ? "text" : kindOf(current));
    setValue(cell.editable ? display(current) : cell.text);
  }
  function apply() {
    if (!preview || !active?.editable || busy) return;
    let next: WorkbookValue;
    if (kind === "blank") next = null;
    else if (kind === "number") {
      if (!value.trim() || !Number.isFinite(Number(value))) {setError("Enter a valid number."); return;}
      next = Number(value);
    } else if (kind === "boolean") next = value.toUpperCase() === "TRUE";
    else next = value;
    if (typeof next === "string" && next.length > 32767) {setError("Excel cells support up to 32,767 characters."); return;}
    const key = keyFor(preview.worksheet, active.address);
    if (count >= 1000 && !edits[key] && next !== active.value) {setError("A maximum of 1,000 cells can be edited per copy."); return;}
    setEdits(previous => {
      const copy = {...previous};
      if (next === active.value) delete copy[key];
      else copy[key] = {worksheet: preview.worksheet, cell: active.address, value: next};
      return copy;
    });
    setInputChanged(false); setError(""); setNotice(`${preview.worksheet}!${active.address} updated in this local draft.`);
  }
  function revert() {
    if (!preview || !active || busy) return;
    setEdits(previous => {const copy = {...previous}; delete copy[keyFor(preview.worksheet, active.address)]; return copy;});
    setInputChanged(false); setValue(display(active.value)); setKind(active.value === null ? "text" : kindOf(active.value)); setNotice("Cell restored."); setError("");
  }
  async function save(withChanges: boolean) {
    if (!preview || busy || (withChanges && inputChanged)) return;
    setSaving(true); setError(""); setNotice("");
    let handle: SaveHandle | undefined;
    try {
      // The picker must run directly in the button's user-activation event,
      // before awaiting the network request. Same-origin iframe or full tab.
      const picker = (window as Window & {showSaveFilePicker?: Picker}).showSaveFilePicker;
      if (picker) {
        try {handle = await picker.call(window, {suggestedName: preview.name, types: [{description: "Excel workbook", accept: {[MIME]: [".xlsx"]}}]});}
        catch (err) {
          if (err instanceof DOMException && err.name === "AbortError") return;
          if (!(err instanceof DOMException && ["SecurityError", "NotAllowedError", "NotSupportedError"].includes(err.name))) throw err;
          // Some browsers/embedded contexts disallow the picker. Standard download fallback.
        }
      }
      const response = await fetch(endpoint, {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({fingerprint: preview.fingerprint, edits: withChanges ? Object.values(edits) : []})});
      if (!response.ok) {const data = await response.json().catch(() => ({})); throw new Error(data.error ?? `Save failed (${response.status}).`);}
      const blob = await response.blob();
      if (handle) {
        const writable = await handle.createWritable();
        try {await writable.write(blob); await writable.close();}
        catch (err) {await writable.abort().catch(() => {}); throw err;}
        setNotice("Workbook saved to the selected location.");
      } else {
        downloadBlob(blob, preview.name);
        setNotice("Workbook download started. To choose a location, enable Ask where to save each file in your browser settings, or open this editor in a new tab.");
      }
      if (withChanges) setLastExport(JSON.stringify(edits));
    } catch (err) {setError(err instanceof Error ? err.message : String(err));}
    finally {setSaving(false);}
  }
  if (!preview) return <main id="main-content" tabIndex={-1} className="wb-shell"><p role={error ? "alert" : "status"} className={error ? "wb-error" : "wb-note"}>{error || "Loading workbook…"}</p>{error && <button className="wb-btn" onClick={() => window.location.reload()}>Retry</button>}</main>;
  return <main id="main-content" tabIndex={-1} className="wb-shell">
    <header className="wb-toolbar">
      <div><strong className="wb-title">{preview.name}</strong><div className="wb-note">{count} changed {count === 1 ? "cell" : "cells"} · Local copy only</div></div>
      <div className="wb-actions">
        <button type="button" className="wb-btn" disabled={busy} onClick={() => void save(false)}>Save without changes</button>
        <button type="button" className="wb-btn wb-primary" disabled={busy || inputChanged} onClick={() => void save(true)}>{saving ? "Saving…" : "Save with changes"}</button>
      </div>
    </header>
    <p className="wb-note">Select a cell, enter a value, and click Apply or press Enter. Save before switching documents. Formulas, protected cells and structured values are read-only. Images and print layout are preserved in the download, not rendered here.</p>
    <div className="wb-form" aria-label="Edit selected cell">
      <span className="wb-address">{active?.address ?? "—"}</span>
      <form onSubmit={event => {event.preventDefault(); apply();}}>
        <select aria-label="Value type" disabled={!active?.editable || busy} value={kind} onChange={event => {const next = event.target.value as Kind; setKind(next); setInputChanged(true); if (next === "boolean") setValue("TRUE"); if (next === "blank") setValue("");}}>
          <option value="text">Text</option><option value="number">Number</option><option value="boolean">TRUE / FALSE</option><option value="blank">Clear cell</option>
        </select>
        {kind === "boolean" ? <select aria-label="Cell value" disabled={!active?.editable || busy} value={value} onChange={event => {setValue(event.target.value); setInputChanged(true);}}><option>TRUE</option><option>FALSE</option></select> : <input aria-label="Cell value" disabled={!active?.editable || busy || kind === "blank"} value={value} maxLength={32767} placeholder="Select a cell" onChange={event => {setValue(event.target.value); setInputChanged(true);}} />}
        <button className="wb-btn wb-primary" disabled={!active?.editable || busy}>Apply</button>
        <button type="button" className="wb-btn" disabled={!active || !edits[keyFor(preview.worksheet, active.address)] || busy} onClick={revert}>Undo cell</button>
      </form>
    </div>
    {inputChanged && <p className="wb-note">Click Apply to include the current value in the edited workbook.</p>}
    {error && <p role="alert" className="wb-error">{error}</p>}
    {notice && <p role="status" className="wb-notice">{notice}</p>}
    {preview.truncated && <p className="wb-note">Preview limited to the first 120 rows and 60 columns. Download to edit the full workbook in Excel.</p>}
    <div className="wb-grid-scroll" aria-label={`Worksheet ${preview.worksheet}`}>
      <table className="wb-grid" style={{width: 44 + preview.widths.reduce((a,b)=>a+b,0)}}>
        <colgroup><col style={{width:44}} />{preview.widths.map((width,c)=><col key={c} style={{width}} />)}</colgroup>
        <thead><tr><th></th>{preview.widths.map((_,c)=><th scope="col" key={c}>{columnLabel(c)}</th>)}</tr></thead>
        <tbody>{preview.rows.map((row,r)=><tr key={r} style={{height:preview.heights[r]}}><th scope="row">{r+1}</th>{row.map((cell,c)=>{
          if (cell.covered) return null;
          const edit = edits[keyFor(preview.worksheet, cell.address)];
          const selected = active?.address === cell.address;
          return <td key={c} rowSpan={cell.rowSpan} colSpan={cell.colSpan} style={{background:cell.fill,color:cell.color,fontWeight:cell.bold?700:400,fontStyle:cell.italic?"italic":"normal",fontSize:cell.fontSize,textAlign:cell.align}} className={`${selected?"wb-selected":""} ${edit?"wb-changed":""}`}><button type="button" disabled={busy} className="wb-cell" onClick={()=>choose(cell)} title={`${cell.address}${cell.editable?"":" (read-only)"}: ${edit?display(edit.value):cell.text}`} aria-label={`${cell.address}: ${edit?display(edit.value):cell.text}${cell.editable?"":" (read-only)"}`}>{edit?display(edit.value):cell.text || "\u00a0"}</button></td>;
        })}</tr>)}</tbody>
      </table>
    </div>
    <nav className="wb-tabs" aria-label="Worksheets">{preview.sheets.map(sheet=><button key={sheet} type="button" disabled={busy} aria-pressed={sheet===preview.worksheet} className={sheet===preview.worksheet?"wb-tab wb-active":"wb-tab"} onClick={()=>void switchSheet(sheet)}>{sheet}</button>)}</nav>
    <footer className="wb-footer">{loading?"Loading worksheet…":"Preview is approximate. Formula results are not recalculated in the browser."}<button type="button" className="wb-btn" disabled={busy || (!count && !inputChanged)} onClick={()=>{if (window.confirm("Discard all local cell edits?")) {setEdits({});setInputChanged(false);setLastExport("{}");setActive(null);setValue("");setNotice("Local edits discarded.");setError("");}}}>Discard edits</button></footer>
  </main>;
}
