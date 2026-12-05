import Link from "next/link";
import { redirect, notFound } from "next/navigation";
import { getServerSession } from "next-auth";
import { ArrowLeft } from "lucide-react";
import { authOptions } from "@/app/api/auth/[...nextauth]/auth-options";
import { prisma } from "@/lib/prisma";
import MasterCompanyForm from "../../MasterCompanyForm";
import { updateCompanyAction, deleteCompanyAction } from "./actions";
import "../../master-companies.css";

interface Props {
  params: Promise<{ id: string }>;
}

export default async function MasterCompanyEditPage({ params }: Props) {
  const session = await getServerSession(authOptions);
  if (!session?.user) redirect("/login");
  if (session.user.role !== "master") redirect("/dashboard");

  const { id } = await params;
  const company = await prisma.company.findUnique({ where: { id } });
  if (!company) notFound();

  return (
    <div className="mc-page">
      <section className="master-hero mc-hero">
        <div className="master-hero-content">
          <p className="master-eyebrow">Companies</p>
          <h1>Edit Company Information</h1>
          <p>Update company details, contractor information, and required documents.</p>
          <span className="master-hero-underline" aria-hidden="true" />
        </div>
        <Link className="mc-outline mc-hero-action" href="/master/companies">
          <ArrowLeft size={19} /> Back to Companies
        </Link>
      </section>

      <MasterCompanyForm
        mode="edit"
        company={company}
        action={updateCompanyAction}
        deleteAction={deleteCompanyAction}
        createdLabel={company.createdAt.toLocaleDateString("en-US")}
        updatedLabel={company.updatedAt.toLocaleDateString("en-US")}
      />
    </div>
  );
}
