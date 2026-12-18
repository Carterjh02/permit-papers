"use client";
import { useEffect, useState, useCallback, type FormEvent } from "react";
import Link from "next/link";

type Row = {id: string; companyId: string; company: {name: string}; name: string; originalName: string; origin: string; submittedByName: string; status: string; documentFormat: string; paymentStatus: string; fee: string | null; quoteAcceptedFee:string|null;quoteAcceptedAt:string|null; reviewNote: string; createdAt: string};
type Company = {id: string; name: string; companyCode: string};
type Template = {id: string; name: string; versionNumber: number; documentFormat: string};
const label = (value: string) => value.toLowerCase().replace(/_/g, " ").replace(/^./, c => c.toUpperCase());
const inputClass = "w-full rounded-md border border-slate-300 bg-transparent p-2 text-sm";
const buttonClass = "rounded-md bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50";
export default function DocumentRequestsPanel({companyId, companyCode, master = false}: {companyId?: string; companyCode?: string; master?: boolean}) {
  const [batch,setBatch] = useState<string[]>([]);
  const [rows,setRows] = useState<Row[]>([]);
  const [companies,setCompanies] = useState<Company[]>([]);
  const [templates,setTemplates] = useState<Template[]>([]);
  const [selectedCompany,setSelectedCompany] = useState(companyId ?? "");
  const [canSubmit,setCanSubmit] = useState(false);
  const [loading,setLoading] = useState(true);
  const [busy,setBusy] = useState(false);
  const [show,setShow] = useState(false);
  const [error,setError] = useState("");
  const [notice,setNotice] = useState("");
  const load = useCallback(async () => {
    try {
      const query = new URLSearchParams();
      if (companyId) query.set("companyId",companyId);
      else if (companyCode) query.set("companyCode",companyCode);
      else if (selectedCompany && master) query.set("templateCompanyId",selectedCompany);
      const res = await fetch(`/api/document-requests?${query}`,{cache:"no-store"});
      const data = await res.json(); if (!res.ok) throw new Error(data.error);
      setRows(data.requests); setCompanies(data.companies); setCanSubmit(data.canSubmit); setTemplates(data.templates);
      if (companyCode) setSelectedCompany(data.companies.find((c: Company) => c.companyCode === companyCode)?.id ?? "");
    } catch(e) {setError(e instanceof Error ? e.message : "Could not load requests.");}
    finally {setLoading(false);}
  },[companyId,companyCode,selectedCompany,master]);
  useEffect(() => {const timer=window.setTimeout(()=>void load(),0);return()=>window.clearTimeout(timer);},[load]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = event.currentTarget; setBusy(true); setError(""); setNotice("");
    try {
      const body = new FormData(form); if(master) body.set("companyId", selectedCompany);
      const res = await fetch("/api/document-requests",{method:"POST",body});
      const data = await res.json().catch(() => ({})); if(!res.ok) throw new Error(data.error ?? `Upload failed (${res.status}).`);
      form.reset(); setShow(false); setNotice(master ? "Draft uploaded. Open it to map, test and approve." : "Mapping request submitted."); await load();
      if(master) window.location.assign(`/master/document-requests/${data.id}`);
    } catch(e) {setError(e instanceof Error ? e.message : "Upload failed.");} finally {setBusy(false);}
  }
  async function action(id: string, body: object) {
    setBusy(true); setError("");
    try { const res=await fetch(`/api/document-requests/${id}`,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});const data=await res.json();if(!res.ok)throw new Error(data.error);await load(); }
    catch(e){setError(e instanceof Error ? e.message : "Request failed.");}finally{setBusy(false);}
  }
  async function download(id: string) {
    try {const res=await fetch(`/api/document-requests/${id}?mode=original`);const data=await res.json();if(!res.ok)throw new Error(data.error);window.location.assign(data.url);} catch(e){setError(e instanceof Error ? e.message : "Download failed.");}
  }
  return <div className="space-y-4 text-sm">
    {error && <p role="alert" className="rounded border border-red-400 p-2 text-red-600">{error}</p>}
    {notice && <p role="status" className="text-green-700">{notice}</p>}
    <div className="flex flex-wrap gap-2">{canSubmit && <button type="button" className={buttonClass} onClick={()=>setShow(!show)}>{show?"Close upload":master?"Upload company document directly":"Request Document Mapping"}</button>}<button type="button" className="rounded border px-3 py-2" onClick={()=>void load()}>Refresh</button></div>
    {show && <form className="space-y-3 rounded-lg border p-3" onSubmit={submit}>
      {master && <label className="block">Company<select required value={selectedCompany} onChange={e=>setSelectedCompany(e.target.value)} className={inputClass} disabled={Boolean(companyId||companyCode)}><option value="">Select company</option>{companies.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}
      <label className="block">Document name<input name="name" required maxLength={180} className={inputClass}/></label>
      <label className="block">PDF or Excel workbook (up to 4 MB)<input name="file" required type="file" accept=".pdf,.xlsx,application/pdf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className={inputClass}/></label>
      <label className="block">Description<textarea name="description" maxLength={4000} className={inputClass}/></label>
      <label className="block">Mapping instructions<textarea name="instructions" maxLength={8000} className={inputClass}/></label>
      {templates.length>0 && <label className="block">Revision of existing document (optional)<select name="revisionOfId" className={inputClass}><option value="">New document</option>{templates.map(t=><option key={t.id} value={t.id}>{t.name} (v{t.versionNumber})</option>)}</select></label>}
      <p>{master?"Direct uploads start as private drafts with payment waived. Map, test and approve to publish.":"Submitting a request is free. Standard mapping costs $39.99 per document; complex documents require an approved quote. No payment is withdrawn by this request. Only upload documents you are authorized to share. The document is not available for jobs until approved."}</p>
      <button type="submit" disabled={busy} className={buttonClass}>{busy?"Uploading…":master?"Upload draft":"Submit request"}</button>
    </form>}
    {master && batch.length > 0 && <Link className={buttonClass} href={`/master/templates/map/batch?requestIds=${encodeURIComponent(JSON.stringify(batch))}`}>Map selected requests ({batch.length})</Link>}
    {loading?<p>Loading document requests…</p>:rows.length===0?<p>No document requests yet.</p>:<div className="space-y-3">{rows.map(row=><article key={row.id} className="rounded-lg border p-3 space-y-2">
      <div className="flex flex-wrap justify-between gap-2"><strong>{master && !["APPROVED","CANCELLED","REJECTED"].includes(row.status) && <input type="checkbox" aria-label={`Select ${row.name} for batch mapping`} checked={batch.includes(row.id)} onChange={e=>setBatch(old=>e.target.checked?[...old,row.id]:old.filter(id=>id!==row.id))} className="mr-2"/>}{row.name} ({row.documentFormat})</strong><span className="rounded border px-2 py-1">{label(row.status)}</span></div>
      {master && <p>{row.company.name} · {row.origin==="MASTER"?"Direct upload":`Requested by ${row.submittedByName}`}</p>}
      <p>{new Date(row.createdAt).toLocaleDateString()} · {row.fee===null?"Fee not assigned":`$${Number(row.fee).toFixed(2)}`} · {label(row.paymentStatus)}</p>
      {row.quoteAcceptedAt && <p>Quote accepted: ${Number(row.quoteAcceptedFee).toFixed(2)}</p>}
      {!master && canSubmit && row.fee!==null && row.paymentStatus==="UNPAID" && !["APPROVED","CANCELLED","REJECTED"].includes(row.status) && (!row.quoteAcceptedAt || Number(row.quoteAcceptedFee)!==Number(row.fee)) && <button type="button" disabled={busy} className={buttonClass} onClick={()=>{if(window.confirm(`Approve the $${Number(row.fee).toFixed(2)} mapping quote? This does not charge your payment method.`))void action(row.id,{action:"acceptQuote",fee:Number(row.fee)});}}>Approve quote</button>}
      {row.reviewNote && <p className="whitespace-pre-wrap">{row.reviewNote}</p>}
      <div className="flex flex-wrap gap-3">
        {master && <Link className="text-blue-600 underline" href={`/master/document-requests/${row.id}`}>Review / map</Link>}
        {canSubmit && <button type="button" className="text-blue-600 underline" onClick={()=>void download(row.id)}>Download original</button>}
        {!master && canSubmit && !["APPROVED","CANCELLED","REJECTED"].includes(row.status) && <button type="button" disabled={busy} className="text-red-600 underline" onClick={()=>{if(window.confirm("Cancel this mapping request?"))void action(row.id,{action:"cancel"});}}>Cancel</button>}
        {!master && canSubmit && row.status==="AWAITING_INFORMATION" && <button type="button" className="text-blue-600 underline" onClick={()=>{const instructions=window.prompt("Provide the requested information");if(instructions?.trim())void action(row.id,{action:"information",instructions});}}>Provide information</button>}
      </div>
    </article>)}</div>}
    {!master && templates.length>0 && <div><h3 className="font-bold">Available company documents</h3>{templates.map(t=><p key={t.id}>{t.name} · v{t.versionNumber}</p>)}</div>}
  </div>;
}
