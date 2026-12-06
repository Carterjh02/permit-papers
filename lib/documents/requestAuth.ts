import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/auth-options";
import { prisma } from "@/lib/prisma";
export class RequestError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}
export async function documentActor() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) throw new RequestError("Sign in required.", 401);
  const actor = await prisma.user.findUnique({where: {id: session.user.id}});
  if (!actor || !["master", "admin", "user"].includes(actor.role.toLowerCase())) throw new RequestError("Access denied.", 403);
  return {...actor, role: actor.role.toLowerCase()};
}
export function canAccess(actor: {role: string; companyId: string | null}, companyId: string) {
  return actor.role === "master" || actor.companyId === companyId;
}
