import { getVerifiedSession } from "@/lib/security/session";


export class RequestError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}
export async function documentActor() {
  const session = await getVerifiedSession();
  if (!session?.user?.id) throw new RequestError("Sign in required.", 401);
  return session.user;
}
export function canAccess(actor: {role: string; companyId: string | null}, companyId: string) {
  return actor.role === "master" || actor.companyId === companyId;
}
