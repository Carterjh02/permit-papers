import { redirect } from "next/navigation";
import { getVerifiedSession } from "@/lib/security/session";
import DashboardClientLayout from "./DashboardClientLayout";

export default async function DashboardLayout({children}:{children:React.ReactNode}) {
  const session = await getVerifiedSession(true);
  if (!session) redirect("/login");
  if (!session.user.policyAccepted) redirect("/policy-acceptance");
  return <DashboardClientLayout>{children}</DashboardClientLayout>;
}
