"use client";
import {useEffect} from "react";
/** Keep keyboard focus inside custom modal dialogs and restore it on close. */
export default function DialogFocus(){
  useEffect(()=>{
    let current:HTMLElement|null=null;
    let previous:HTMLElement|null=null;
    let lastFocused:HTMLElement|null=null;
    const items=(el:HTMLElement)=>Array.from(el.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')).filter(e=>e.getClientRects().length>0 && !e.closest('[inert]'));
    const sync=()=>{
      const dialogs=Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"][aria-modal="true"]')).filter(d=>d.getClientRects().length>0);
      const next=dialogs.at(-1)??null;
      if(next===current)return;
      if(!current&&next)previous=lastFocused??(document.activeElement instanceof HTMLElement?document.activeElement:null);
      current=next;
      if(current&&!current.contains(document.activeElement)){
        const first=items(current)[0]; if(first)first.focus();else{current.tabIndex=-1;current.focus();}
      }else if(!current){if(previous?.isConnected)previous.focus();previous=null;}
    };
    const focus=(event:FocusEvent)=>{if(!current&&event.target instanceof HTMLElement)lastFocused=event.target;};
    const key=(e:KeyboardEvent)=>{
      if(!current||e.key!=="Tab")return;
      const all=items(current),first=all[0],last=all.at(-1);
      if(!first||!last){e.preventDefault();current.focus();return;}
      if(e.shiftKey&&(document.activeElement===first||!current.contains(document.activeElement))){e.preventDefault();last.focus();}
      else if(!e.shiftKey&&(document.activeElement===last||!current.contains(document.activeElement))){e.preventDefault();first.focus();}
    };
    const observer=new MutationObserver(sync);
    observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:["aria-modal","hidden"]});
    document.addEventListener("keydown",key);document.addEventListener("focusin",focus);sync();
    return()=>{observer.disconnect();document.removeEventListener("keydown",key);document.removeEventListener("focusin",focus);};
  },[]);
  return null;
}
