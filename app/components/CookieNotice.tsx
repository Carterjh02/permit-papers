"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
const key="pp-essential-cookie-notice-v1";
export default function CookieNotice(){
  const [visible,setVisible]=useState(false);
  useEffect(()=>{
    const timer=window.setTimeout(()=>{try{setVisible(localStorage.getItem(key)!=="acknowledged");}catch{setVisible(true);}},0);
    const reopen=()=>setVisible(true);
    window.addEventListener("pp-cookie-notice",reopen);
    return()=>{window.clearTimeout(timer);window.removeEventListener("pp-cookie-notice",reopen);};
  },[]);
  function acknowledge(){try{localStorage.setItem(key,"acknowledged");}catch{}setVisible(false);}
  if(!visible)return null;
  return <aside aria-label="Cookie notice" className="fixed z-[200] bottom-3 left-3 right-3 sm:left-auto sm:right-5 max-w-xl rounded-xl border border-slate-200 bg-white shadow-xl p-5 text-slate-800">
    <div className="font-bold text-slate-900">Essential cookies</div>
    <p className="mt-1 text-sm leading-relaxed">We use essential cookies and browser preferences to keep PermitPapers secure and functional. Sign-in and account features require essential cookies. We do not use advertising or optional analytics trackers.</p>
    <div className="mt-3 flex flex-wrap items-center gap-4"><Link href="/cookies" className="text-sm font-semibold text-blue-800 underline">Cookie Policy</Link><button className="ml-auto bg-blue-700 rounded-lg px-4 py-2 text-sm text-white font-semibold" type="button" onClick={acknowledge}>Understood</button></div>
  </aside>;
}
