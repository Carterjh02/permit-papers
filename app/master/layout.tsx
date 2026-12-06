import type { ReactNode } from "react";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/app/api/auth/[...nextauth]/auth-options";
import { prisma } from "@/lib/prisma";
import MasterNav from "./MasterNav";
import "./master.css";

interface MasterLayoutProps {
  children: ReactNode;
}

export default async function MasterLayout({ children }: MasterLayoutProps) {
  const session = await getServerSession(authOptions);

  if (!session?.user) redirect("/login");
  if (session.user.role !== "master") redirect("/dashboard");

  const displayName =
    session.user.username || session.user.name || "Master Account";

  const requestCount = await prisma.companyDocumentRequest.count({ where: { status: "SUBMITTED", origin: "COMPANY" } });
  return (
    <div
      className="master-root"
      data-theme="light"
      data-font="inter"
      data-density="comfortable"
    >
      <MasterNav displayName={displayName} requestCount={requestCount} />
      <main id="master-content" className="master-main">
        {children}
      </main>
    </div>
  );
}
