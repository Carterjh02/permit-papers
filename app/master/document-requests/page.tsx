import DocumentRequestsPanel from "@/app/components/documents/DocumentRequestsPanel";
export default async function DocumentRequestsPage({searchParams}: {searchParams: Promise<{companyCode?: string}>}) {
  const {companyCode}=await searchParams;
  return <div className="space-y-6"><section className="master-hero"><div className="master-hero-content"><p className="master-eyebrow">Company documents</p><h1>Document Requests</h1><p>Review company requests and upload, map, test or approve company-specific documents.</p></div></section><section className="rounded-xl border p-5"><DocumentRequestsPanel master companyCode={companyCode} /></section></div>;
}
