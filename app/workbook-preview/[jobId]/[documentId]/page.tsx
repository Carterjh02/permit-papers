import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { documentActor, canAccess, RequestError } from "@/lib/documents/requestAuth";
import WorkbookEditor from "./WorkbookEditor";
import "./workbook.css";

export const dynamic = "force-dynamic";
export default async function WorkbookPage({params}: {params: Promise<{jobId: string; documentId: string}>}) {
  const {jobId, documentId} = await params;
  const actor = await documentActor().catch((error: unknown) => {
    if (error instanceof RequestError && error.status === 401) redirect("/login");
    if (error instanceof RequestError && error.status === 403) notFound();
    throw error;
  });
  const doc = await prisma.jobDocument.findFirst({where: {id: documentId, jobId}, select: {templateOutputPath: true, job: {select: {companyId: true}}}});
  if (!doc?.templateOutputPath?.toLowerCase().endsWith(".xlsx") || !canAccess(actor, doc.job.companyId)) notFound();
  return <WorkbookEditor endpoint={`/api/jobs/${encodeURIComponent(jobId)}/documents/${encodeURIComponent(documentId)}/workbook`} />;
}
