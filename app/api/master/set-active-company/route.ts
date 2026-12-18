import { NextResponse } from "next/server";
import { getVerifiedSession } from "@/lib/security/session";
import { prisma } from "@/lib/prisma";
export async function POST(req: Request) {
  const session = await getVerifiedSession();
  if (!session) return NextResponse.json({error:"Unauthorized"}, {status:401});
  if (session.user.role !== "master") return NextResponse.json({error:"Forbidden"}, {status:403});
  const body = await req.json().catch(() => null);
  const companyId = body?.companyId;
  if (typeof companyId !== "string" || !(await prisma.company.findUnique({where:{id:companyId},select:{id:true}}))) return NextResponse.json({error:"Invalid company"}, {status:400});
  await prisma.user.update({where:{id:session.user.id},data:{activeCompanyId:companyId}});
  return NextResponse.json({ok:true,companyId});
}
