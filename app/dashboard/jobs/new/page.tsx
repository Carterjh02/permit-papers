import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/auth-options";
import { redirect } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import JobFormClient from "../JobFormClient";
import {
  createJobAction,
  createMinimalJob,
  uploadSnippetImmediately,
  addTemplateAction,
  removeTemplateAction,
} from "../serverActions";

export default async function NewJobPage() {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");

  const user = session.user;
  const companyId = user.role === "master" ? user.activeCompanyId : user.companyId;
  if (!companyId) return <div className="p-10">No active company selected.</div>;

  const company = await prisma.company.findUnique({ where: { id: companyId } });
  if (!company) return <div className="p-10">Company not found.</div>;

  return (
    <div className="pp-job-page">
      <div className="pp-job-hero">
        <div className="pp-job-hero-copy">
          <p className="pp-job-eyebrow">CREATE NEW JOB</p>
          <h1>Create New Job</h1>
          <p>Add job details, customer information, and project documents.</p>
          <span className="pp-hero-underline" />
        </div>
        <Link href="/dashboard" className="pp-btn-outline pp-hero-back"><ArrowLeft size={18} /> Back to Jobs</Link>
      </div>

      <JobFormClient
        mode="create"
        companyCode={company.companyCode}
        initialJob={{
          description: company.descOfImprov ?? "",
          companyId,
          createdBy: user.username,
          snippetPath: null,
          snippetSignedUrl: null,
          status: "new",
        }}
        initialTemplates={[]}
        onSave={async (formData: FormData) => {
          "use server";
          await createJobAction(formData);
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
        onCreateMinimalJob={async (id, createdBy) => {
          "use server";
          return createMinimalJob(id, createdBy);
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
