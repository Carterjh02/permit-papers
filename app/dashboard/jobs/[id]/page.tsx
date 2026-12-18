import { prisma } from "@/lib/prisma";
import { getVerifiedSession } from "@/lib/security/session";

import { redirect, notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import JobFormClient from "../JobFormClient";
import DeleteJobButton from "./DeleteJobButton";
import {
  updateJobAction,
  addTemplateAction,
  removeTemplateAction,
  deleteJobAction,
  createMinimalJob,
  uploadSnippetImmediately,
} from "../serverActions";
import type { JobDocument } from "@prisma/client";
import { templateSource } from "@/lib/documents/templateStorage";
import {requirePrivateCompanyStorage} from "@/lib/documents/privateStorage";
import { supabaseServer } from "@/lib/supabaseServer";

interface PageProps { params: Promise<{ id: string }> }

export default async function JobEditPage({ params }: PageProps) {
  const { id } = await params;
  const session = await getVerifiedSession();
  if (!session) redirect("/login");

  const user = session.user;
  const job = await prisma.job.findUnique({
    where: { id },
    include: { company: true, documents: true },
  });
  if (!job) notFound();

  const allowed = user.role === "master" ||
    user.companyId === job.companyId;
  if (!allowed) redirect("/dashboard");

  let freshSnippetUrl: string | null = null;
  if (job.snippetPath && job.snippetPath.startsWith(`${job.company.companyCode}/jobs/${job.jobNumber}/`)) {
    await requirePrivateCompanyStorage();
    const { data } = await supabaseServer.storage
      .from("companies")
      .createSignedUrl(job.snippetPath, 60 * 60);
    freshSnippetUrl = data?.signedUrl ?? null;
  }

  let freshSketchUrl: string | null = null;
  if (job.paSketchPath && job.paSketchPath.startsWith(`${job.company.companyCode}/jobs/${job.jobNumber}/`)) {
    await requirePrivateCompanyStorage();
    const { data } = await supabaseServer.storage.from("companies").createSignedUrl(job.paSketchPath, 3600);
    freshSketchUrl = data?.signedUrl ?? null;
  }

  const initialJob = {
    municipality: job.municipality,
    yearBuilt: job.yearBuilt,
    sketchUrl: freshSketchUrl,
    customerName: job.customerName,
    customerPhone: job.customerPhone,
    customerEmail: job.customerEmail,
    customerAddress: job.customerAddress,
    customerCity: job.customerCity,
    customerState: job.customerState,
    customerZip: job.customerZip,
    legalDescription: job.legalDescription,
    taxFolioNumber: job.taxFolioNumber,
    jobValue: job.jobValue,
    roofingJobValue: job.roofingJobValue,
    mechanicalJobValue: job.mechanicalJobValue,
    electricJobValue: job.electricJobValue,
    roofingDescOfImprov: job.roofingDescOfImprov,
    mechanicalDescOfImprov: job.mechanicalDescOfImprov,
    electricDescOfImprov: job.electricDescOfImprov,
    description: job.description ?? "",
    snippetPath: job.snippetPath ?? null,
    snippetSignedUrl: freshSnippetUrl,
    companyId: job.companyId,
    createdBy: user.username,
    jobNumber: job.jobNumber,
    crmNumber: job.crmNumber,
    status: job.status,
    jobTypes: job.jobTypes,
  };

  const initialTemplates = job.documents
    .map((document: JobDocument) => ({
      id: document.id,
      templateName: document.templateName,
      templatePath: (() => {
        const raw = document.templateSourcePath ?? document.templatePath ?? "";
        try { const source = templateSource(raw, job.company.companyCode); return `${source.bucket}/${source.path}`; }
        catch { return raw; }
      })(),
    }))
    .filter((document) => Boolean(document.templatePath));

  return (
    <div className="pp-job-page">
      <div className="pp-job-hero">
        <div className="pp-job-hero-copy">
          <p className="pp-job-eyebrow">EDIT JOB</p>
          <h1>Edit Job #{job.jobNumber}</h1>
          <p>Update customer information, property details, and documents.</p>
          <span className="pp-hero-underline" />
        </div>
        <div className="pp-hero-buttons">
          <Link href="/dashboard" className="pp-btn-outline pp-hero-back"><ArrowLeft size={18} /> Back to Jobs</Link>
          {user.role==="admin" && <DeleteJobButton
            jobNumber={job.jobNumber}
            action={async () => {
              "use server";
              await deleteJobAction(job.id);
            }}
          />}
        </div>
      </div>

      <JobFormClient
        mode="edit"
        jobId={job.id}
        companyCode={job.company.companyCode}
        initialJob={initialJob}
        initialTemplates={initialTemplates}
        onSave={async (formData) => {
          "use server";
          formData.set("route_job_id", id);
          await updateJobAction(formData);
        }}
        onAddTemplate={async (jobId, paths) => {
          "use server";
          const added = [];
          for (const path of paths) added.push(await addTemplateAction(jobId, path));
          return added;
        }}
        onRemoveTemplate={async (jobDocumentId) => {
          "use server";
          await removeTemplateAction(jobDocumentId);
        }}
        onCreateMinimalJob={async (companyId, createdBy) => {
          "use server";
          return createMinimalJob(companyId, createdBy);
        }}
        onUploadSnippet={async (jobId, file) => {
          "use server";
          const result = await uploadSnippetImmediately(jobId, file);
          return {
            publicUrl: result.signedUrl,
            ocrText: result.ocrText,
            parsed: result.parsed,
            jobNumber: result.jobNumber,
            companyCode: result.companyCode,
          };
        }}
      />
    </div>
  );
}
