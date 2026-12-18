import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import bcrypt from "bcryptjs";
import { POLICY_VERSION } from "@/lib/legal/constants";
import { companyCodeFromName, validateCredentials } from "@/lib/security/rules";
import { consumeLimit, requestAddress } from "@/lib/security/throttle";

export async function POST(req: Request) {
  try {
    if (!(await consumeLimit("signup-ip", requestAddress(req.headers), 15, 3600))) return NextResponse.json({error:"Too many attempts. Please try again later."},{status:429});
    const body = await req.json().catch(() => null);
    const companyName = typeof body?.companyName === "string" ? body.companyName.trim() : "";
    const username = typeof body?.username === "string" ? body.username.trim() : "";
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = body?.password;
    if (companyName.length < 2 || companyName.length > 150) return NextResponse.json({error:"Company name must contain 2 to 150 characters."},{status:400});
    // No caller-supplied role, tenant, company code, policy version, or timestamp
    // is ever used to grant privileges. Reject explicit attempts to override.
    if (["role","userRole","companyId","companyCode","activeCompanyId","authVersion","policyVersion"].some(k => Object.hasOwn(body ?? {}, k))) return NextResponse.json({error:"Invalid signup fields."},{status:400});
    if (body?.agreePolicy !== true || body?.confirmEligibility !== true || body?.agreementVersion !== POLICY_VERSION) return NextResponse.json({error:"Confirm your eligibility and accept the current Terms and Privacy Policy."},{status:400});
    let companyCode: string;
    try { validateCredentials(username,password,email); companyCode=companyCodeFromName(companyName); } catch(e) {return NextResponse.json({error:e instanceof Error?e.message:"Invalid account details."},{status:400});}
    if (!(await consumeLimit("signup-account",username.toLowerCase(),5,3600))) return NextResponse.json({error:"Too many attempts. Please try again later."},{status:429});
    const passwordHash = await bcrypt.hash(password, 12);
    await prisma.$transaction(async tx => {
      // Serialize case-insensitive collision checks for signup and reserve the
      // generated code. Never attach a signup to a pre-existing company.
      await tx.$queryRaw`SELECT 1::int FROM (SELECT pg_advisory_xact_lock(hashtext(${companyCode}))) AS locked`;
      if (await tx.company.findFirst({where:{OR:[{companyCode:{equals:companyCode,mode:"insensitive"}},{name:{equals:companyName,mode:"insensitive"}}]},select:{id:true}})) throw new Error("COMPANY_EXISTS");
      const company = await tx.company.create({data:{name:companyName,companyCode}});
      const user = await tx.user.create({data:{username,email,passwordHash,role:"admin",companyId:company.id,activeCompanyId:company.id,policyVersion:POLICY_VERSION}});
      await tx.policyAcceptance.create({data:{userId:user.id,companyId:company.id,version:POLICY_VERSION}});
    });
    return NextResponse.json({success:true});
  } catch(e) {
    if (e instanceof Error && e.message==="COMPANY_EXISTS") return NextResponse.json({error:"That company already exists. Contact support for access."},{status:409});
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code==="P2002") return NextResponse.json({error:"Username or company code already exists."},{status:409});
    console.error("Signup failed", e instanceof Error?e.name:"unknown");
    return NextResponse.json({error:"Unable to create account. Try again or contact support."},{status:500});
  }
}
