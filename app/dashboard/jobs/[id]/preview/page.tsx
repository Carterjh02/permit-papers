import { prisma } from "@/lib/prisma";
import { getVerifiedSession } from "@/lib/security/session";

import { redirect, notFound } from "next/navigation";
import { requirePrivateCompanyStorage } from "@/lib/documents/privateStorage";
import { supabaseServer } from "@/lib/supabaseServer";
import Link from "next/link";
import { ArrowLeft, Plus, UserRound, MapPin, CalendarDays, FileText } from "lucide-react";
import PreviewDocumentsClient from "./PreviewDocumentsClient";
import "../../JobPages.css";

interface PageProps { params: Promise<{ id: string }> }

export default async function JobPreviewPage({ params }: PageProps) {
  const { id } = await params;
  const session = await getVerifiedSession();
  if (!session) redirect("/login");

  const job = await prisma.job.findUnique({
    where: { id },
    include: { company: true, documents: true },
  });
  if (!job) notFound();
  const user = session.user;
  const allowed = user.role === "master" ||
    user.companyId === job.companyId;
  if (!allowed) redirect("/dashboard");

  // Generate fresh signed URLs for every page load rather than relying on
  // potentially expired URLs persisted during PDF generation.
  if(job.documents.some(doc=>doc.templateOutputPath)) await requirePrivateCompanyStorage();
  const previews = await Promise.all(
    job.documents
      .filter((document) => Boolean(document.templateOutputPath?.startsWith(`${job.company.companyCode}/jobs/${job.jobNumber}/`)))
      .map(async (document) => {
        const { data, error } = await supabaseServer.storage
          .from("companies")
          .createSignedUrl(document.templateOutputPath!, 60 * 60);
        if (error || !data?.signedUrl) {
          console.error("Preview URL failed:", document.id, error);
          return null;
        }
        const format = document.templateOutputPath!.toLowerCase().endsWith(".xlsx") ? "XLSX" : "PDF";
        const name = document.templateName.replace(/\.(pdf|xlsx)$/i, "") + (format === "XLSX" ? ".xlsx" : ".pdf");
        const download = await supabaseServer.storage.from("companies").createSignedUrl(document.templateOutputPath!, 3600, {download: name});
        return { id: document.id, name, url: data.signedUrl, downloadUrl: download.data?.signedUrl ?? data.signedUrl, format };
      })
  );
  const documents = previews.filter((document): document is NonNullable<typeof document> => document !== null);
  const failed = job.documents.filter(document => !documents.some(preview => preview.id === document.id));
  const location = [job.customerAddress, job.customerCity, job.customerState, job.customerZip]
    .filter(Boolean).join(", ");

  return (
    <div className="pp-job-page">
      <div className="pp-job-hero">
        <div className="pp-job-hero-copy">
          <p className="pp-job-eyebrow">JOB DOCUMENTS</p>
          <h1>Preview Documents - Job {job.jobNumber}</h1>
          <p>Review, open, and download generated documents for this job.</p>
          <span className="pp-hero-underline" />
        </div>
        <div className="pp-hero-buttons">
          <Link href={`/dashboard/jobs/${id}`} className="pp-btn-outline"><ArrowLeft size={18} /> Back to Job</Link>
          <Link href="/dashboard/jobs/new" className="pp-btn-primary"><Plus size={18} /> Create New Job</Link>
        </div>
      </div>
      <section className="pp-preview-summary" aria-label="Job summary">
        <div><UserRound/><span><small>Customer</small><strong>{job.customerName || "Not entered"}</strong></span></div>
        <div><MapPin/><span><small>Address</small><strong>{location || "Not entered"}</strong></span></div>
        <div><CalendarDays/><span><small>Created</small><strong>{new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" }).format(job.createdAt)}</strong></span></div>
        <div><FileText/><span><small>Documents</small><strong>{documents.length} / {job.documents.length}</strong></span></div>
      </section>
      {failed.length > 0 && <section role="alert" className="rounded-xl border border-red-300 bg-red-50 p-4 text-red-800">
        <h2 className="font-bold">Some selected documents could not be previewed</h2>
        {failed.map(document => <p key={document.id}>{document.templateName}: {document.templateOutputPath ? "Stored output could not be opened." : document.generationError ?? "No generated output. Source retrieval, document processing or output storage may have failed."}</p>)}
        <p>Return to the job and save again to retry. Contact support if this persists.</p>
      </section>}
      <PreviewDocumentsClient documents={documents} jobId={id} />
    </div>
  );
}
