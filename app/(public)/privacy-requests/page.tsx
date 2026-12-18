import Link from "next/link";
import {redirect} from "next/navigation";
import LegalPage from "../LegalPage";
import {getVerifiedSession} from "@/lib/security/session";
import {prisma} from "@/lib/prisma";
import {consumeLimit} from "@/lib/security/throttle";
export default async function PrivacyRequests({searchParams}:{searchParams:Promise<{submitted?:string}>}){
  const session=await getVerifiedSession(true);
  const submitted=(await searchParams).submitted==="1";
  const admin=session?.user.role==="admin" && Boolean(session.user.companyId);
  async function requestPrivacy(form:FormData){
    "use server";
    const current=await getVerifiedSession(true);
    if(!current)redirect("/login");
    const type=String(form.get("type")??"");
    if(!["ACCESS","CORRECTION","DELETE_PERSONAL","DELETE_COMPANY"].includes(type))throw new Error("Invalid request.");
    if(type==="DELETE_COMPANY"&&(current.user.role!=="admin"||!current.user.companyId))throw new Error("Company administrator required.");
    if(form.get("confirm")!=="on")throw new Error("Confirm that you are authorized to request this action.");
    if(!(await consumeLimit("privacy",current.user.id,5,86400)))throw new Error("Too many requests. Contact support.");
    await prisma.privacyRequest.create({data:{userId:current.user.id,companyId:current.user.companyId,type}});
    redirect("/privacy-requests?submitted=1");
  }
  const rows=session?await prisma.privacyRequest.findMany({where:{userId:session.user.id},orderBy:{createdAt:"desc"},take:20,select:{id:true,type:true,status:true,createdAt:true}}):[];
  return <LegalPage title="Privacy & Data Requests">
    <p>Request access, correction or deletion of information associated with your account. We verify identity and authority before processing requests; submitting a request does not automatically delete records or cancel a subscription.</p>
    {submitted&&session&&<p role="status" className="rounded-lg bg-green-50 border border-green-300 p-3 text-green-900">Your request has been received for verification. We will follow up through your registered contact details.</p>}
    {admin&&<section className="border border-slate-200 rounded-lg p-5 mt-6"><h2>Export company records</h2><p>Download a CSV of company and job record fields. PDFs, workbooks, snippets and other uploaded files are not included.</p><a href="/api/privacy/export" download className="font-semibold underline">Download company and jobs CSV</a></section>}
    {session?<form action={requestPrivacy} className="mt-6 space-y-4 rounded-lg border border-slate-200 p-5">
      <label className="block font-semibold">Request type<select name="type" required className="mt-2 block w-full border rounded p-2 font-normal"><option value="ACCESS">Access my information</option><option value="CORRECTION">Correct my information</option><option value="DELETE_PERSONAL">Request permanent deletion of my account information</option>{admin&&<option value="DELETE_COMPANY">Request permanent deletion of the company and job records</option>}</select></label>
      <label className="flex items-start gap-3"><input className="mt-1" type="checkbox" name="confirm" required/>I have authority to make this request and understand it requires verification before processing.</label>
      <button type="submit" className="bg-blue-700 text-white font-semibold rounded px-5 py-3">Submit privacy request</button>
    </form>:<p><Link href="/login">Sign in</Link> to submit an account-linked request. If you do not have an account, contact us using the email below.</p>}
    {rows.length>0&&<section><h2>My requests</h2><ul>{rows.map(row=><li key={row.id}>{row.createdAt.toLocaleDateString("en-US")} · {row.type.replaceAll("_"," ").toLowerCase()} · {row.status.toLowerCase()}</li>)}</ul></section>}
    <h2>Contact and verification</h2><p>For homeowners, non-account holders, corrections requiring context, or assistance with an existing request, email <a href="mailto:admin@permitpapers.com?subject=Privacy%20request">admin@permitpapers.com</a>. Include your name, the request type and relevant company, if known. Do not send passwords, payment details, sensitive documents or copies of identification until we provide appropriate secure instructions. We may ask you to verify identity or work with the business that originally provided the information. We respond within applicable legal timeframes.</p>
    <p>We may retain limited information where needed for lawful recordkeeping, billing, security, disputes or legal obligations. Backup expiration follows the applicable backup cycle.</p>
  </LegalPage>;
}
