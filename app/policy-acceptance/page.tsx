import Link from "next/link";
import {redirect} from "next/navigation";
import {getVerifiedSession} from "@/lib/security/session";
import {POLICY_VERSION} from "@/lib/legal/constants";
import {prisma} from "@/lib/prisma";
import PublicFooter from "@/app/(public)/PublicFooter";
export default async function PolicyAcceptancePage() {
  const session = await getVerifiedSession(true);
  if (!session) redirect("/login");
  if (session.user.policyAccepted) redirect(session.user.role === "master" ? "/master" : "/dashboard");
  async function accept(form:FormData) {
    "use server";
    const current = await getVerifiedSession(true);
    if (!current) redirect("/login");
    if (form.get("agree") !== "on" || form.get("eligibility") !== "on" || form.get("version") !== POLICY_VERSION) throw new Error("Both confirmations are required.");
    await prisma.$transaction(async tx=>{
      await tx.policyAcceptance.upsert({where:{userId_version:{userId:current.user.id,version:POLICY_VERSION}},update:{},create:{userId:current.user.id,companyId:current.user.companyId,version:POLICY_VERSION}});
      await tx.user.update({where:{id:current.user.id},data:{policyVersion:POLICY_VERSION}});
    });
    redirect("/dashboard");
  }
  return <><main id="main-content" tabIndex={-1} className="mx-auto my-20 max-w-2xl rounded-2xl bg-white border border-slate-200 p-8">
    <h1 className="text-3xl font-bold text-slate-900">Review our updated policies</h1><p className="my-4">Before continuing, please review the current policies (effective December 18, 2026). Your company and existing records will remain intact.</p>
    <ul className="my-4 space-y-2"><li><Link className="underline text-blue-800" href="/terms" target="_blank">Terms of Service</Link></li><li><Link className="underline text-blue-800" href="/privacy" target="_blank">Privacy Policy</Link></li><li><Link className="underline text-blue-800" href="/refunds" target="_blank">Refund and cancellation policy</Link></li></ul>
    <form action={accept} className="space-y-4">
      <input type="hidden" name="version" value={POLICY_VERSION}/>
      <label className="flex gap-3 items-start"><input required type="checkbox" name="eligibility" className="mt-1"/>I am at least 18 and authorized to use PermitPapers for business or professional purposes.</label>
      <label className="flex gap-3 items-start"><input required type="checkbox" name="agree" className="mt-1"/>I agree to the Terms of Service and acknowledge the Privacy Policy and Refund &amp; Cancellation Policy.</label>
      <button className="bg-blue-700 text-white rounded-lg px-5 py-3 font-semibold" type="submit">Accept and continue</button>
    </form><p className="mt-4 text-sm">Not ready to agree? <Link className="underline" href="/privacy-requests">Contact us about your records or privacy rights.</Link></p>
  </main><PublicFooter/></>;
}
