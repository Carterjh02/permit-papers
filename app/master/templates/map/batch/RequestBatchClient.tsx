"use client";
import {useState} from "react";
import Link from "next/link";
import RequestMappingClient from "../../../document-requests/[id]/RequestMappingClient";
export default function RequestBatchClient({ids}:{ids:string[]}) {
  const [active,setActive]=useState(0);
  return <div className="space-y-4"><div className="rounded-xl border p-4"><Link href="/master/document-requests" className="text-blue-600 underline">Back to Document Requests</Link><h1 className="text-xl font-bold">Batch document mapping</h1><p>Document {active+1} of {ids.length}. Save mappings and test each document before proceeding to the next.</p><div className="mt-3 flex flex-wrap gap-2">{ids.map((id,i)=><button type="button" key={id} className={`rounded border px-3 py-2 ${active===i?"bg-blue-700 text-white":""}`} onClick={()=>{if(i!==active&&window.confirm("Switch documents? Unsaved mapping edits will be discarded."))setActive(i);}}>Document {i+1}</button>)}</div></div><RequestMappingClient key={ids[active]} id={ids[active]}/></div>;
}
