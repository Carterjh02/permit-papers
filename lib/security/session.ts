import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/app/api/auth/[...nextauth]/auth-options";
import { validRole } from "./rules";
export async function getVerifiedSession(allowPendingPolicy = false) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !validRole(session.user.role)) return null;
  if (!allowPendingPolicy && !session.user.policyAccepted) return null;
  return session;
}
export async function requireMasterPage() {
  const session = await getVerifiedSession();
  if (!session) redirect("/login");
  if (session.user.role !== "master") redirect("/dashboard");
  return session;
}
