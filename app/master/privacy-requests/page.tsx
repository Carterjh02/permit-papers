import {requireMasterPage} from "@/lib/security/session";
import {prisma} from "@/lib/prisma";
import {revalidatePath} from "next/cache";
export default async function MasterPrivacyRequests(){
  await requireMasterPage();
  const rows=await prisma.privacyRequest.findMany({orderBy:{createdAt:"desc"},take:200});
  const users=await prisma.user.findMany({where:{id:{in:rows.map(r=>r.userId)}},select:{id:true,username:true,email:true}});
  const byUser=new Map(users.map(u=>[u.id,u]));
  async function review(form:FormData){
    "use server";
    const session=await requireMasterPage();
    const id=String(form.get("id")??"");
    const status=String(form.get("status")??"");
    if(form.get("confirm")!=="on")throw new Error("Confirm that the requested review step has been completed.");
    const row=await prisma.privacyRequest.findUnique({where:{id}});
    const allowed=row?.status==="RECEIVED"?["VERIFIED","DENIED"]:row?.status==="VERIFIED"?["COMPLETED","DENIED"]:[];
    if(!row||!allowed.includes(status))throw new Error("Invalid transition.");
    const result=await prisma.privacyRequest.updateMany({where:{id,status:row.status},data:{status,reviewedById:session.user.id,reviewedAt:new Date()}});
    if(result.count!==1)throw new Error("Request changed; reload.");
    revalidatePath("/master/privacy-requests");
  }
  return <div className="space-y-6"><section className="master-hero"><h1>Privacy requests</h1><p>Verify identity and company authority, retain required legal records and manually complete approved access, correction or deletion requests. Only mark completed after all applicable systems have been checked. Status changes do not execute deletion.</p></section>
    {rows.length===0?<p>No privacy requests.</p>:rows.map(row=><article key={row.id} className="border rounded-lg p-5 space-y-3"><h2 className="font-semibold">{row.type.replaceAll("_"," ")} · {row.status}</h2><p>{row.createdAt.toISOString()} · Request {row.id}</p><p>User: {byUser.get(row.userId)?.username??row.userId} · {byUser.get(row.userId)?.email??"No account email"} · Company {row.companyId??"None"}</p>{["RECEIVED","VERIFIED"].includes(row.status)&&<form action={review} className="flex flex-wrap gap-3 items-center"><input type="hidden" name="id" value={row.id}/><select name="status" aria-label="Review status" className="border rounded p-2">{row.status==="RECEIVED"?<option value="VERIFIED">Identity and authority verified</option>:<option value="COMPLETED">Request fully completed</option>}<option value="DENIED">Denied (contact requester separately)</option></select><label><input type="checkbox" name="confirm" required/> I confirm this step is complete</label><button className="bg-blue-700 text-white rounded px-3 py-2" type="submit">Record review</button></form>}</article>)}
  </div>
}
