import {redirect} from "next/navigation";
import {getVerifiedSession} from "@/lib/security/session";
export default async function AuthRedirectPage() {
  const session = await getVerifiedSession(true);
  if (!session) redirect("/login");
  if (!session.user.policyAccepted) redirect("/policy-acceptance");
  redirect(session.user.role === "master" ? "/master" : "/dashboard");
}
