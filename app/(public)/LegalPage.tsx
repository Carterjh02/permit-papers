import Link from "next/link";
import {LEGAL_LINKS} from "@/lib/legal/constants";
export default function LegalPage({title,children}:{title:string;children:React.ReactNode}) {
  return <article className="mx-auto max-w-4xl px-5 py-12 sm:py-16 text-[#24364e] leading-relaxed">
    <p className="text-sm text-[#52627b]">PermitPapers.com LLC · Effective December 18, 2026</p>
    <h1 className="mt-2 mb-7 text-4xl sm:text-5xl font-bold text-[#0a1737]">{title}</h1>
    <div className="pp-legal-content">{children}</div>
    <nav aria-label="Related policies" className="mt-10 border-t border-slate-200 pt-5 flex flex-wrap gap-x-5 gap-y-3 text-sm">{LEGAL_LINKS.map(item=><Link key={item.href} href={item.href} className="text-[#0055c8] underline">{item.label}</Link>)}</nav>
  </article>;
}
