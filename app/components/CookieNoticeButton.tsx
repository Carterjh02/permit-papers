"use client";
export default function CookieNoticeButton(){return <button type="button" className="rounded-lg border border-blue-700 px-4 py-2 font-semibold text-blue-800" onClick={()=>window.dispatchEvent(new Event("pp-cookie-notice"))}>View cookie notice</button>}
