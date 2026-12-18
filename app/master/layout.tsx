import type { ReactNode } from "react";
import { getVerifiedSession } from "@/lib/security/session";
import { redirect } from "next/navigation";

import { prisma } from "@/lib/prisma";
import MasterShell from "./MasterShell";
import { isPortalTheme } from "@/lib/preferences/portalTheme";
import "./master.css";

interface MasterLayoutProps {
  children: ReactNode;
}

export default async function MasterLayout({ children }: MasterLayoutProps) {
  const session = await getVerifiedSession();

  if (!session?.user) redirect("/login");
  if (session.user.role !== "master") redirect("/dashboard");

  const displayName =
    session.user.username || session.user.name || "Master Account";

  const [requestCount, preferences] = await Promise.all([
    prisma.companyDocumentRequest.count({ where: { status: "SUBMITTED", origin: "COMPANY" } }),
    prisma.userPreferences.findUnique({ where: { userId: session.user.id }, select: { theme: true } }),
  ]);
  return (
    <MasterShell userId={session.user.id} displayName={displayName} requestCount={requestCount}
      savedTheme={isPortalTheme(preferences?.theme) ? preferences.theme : "light"}>
      {children}
    </MasterShell>
  );
}
