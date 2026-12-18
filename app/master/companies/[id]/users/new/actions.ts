"use server";
import { redirect } from "next/navigation";
import {requireMasterPage} from "@/lib/security/session";
import {createAccount} from "@/lib/security/accounts";
export async function createUserAction(formData:FormData) {
  const current=await requireMasterPage();
  const companyId=String(formData.get("company_id")??"");
  await createAccount(current.user,{companyId,username:String(formData.get("username")??""),email:null,password:String(formData.get("password")??""),role:formData.get("role")});
  redirect("/master/companies/"+encodeURIComponent(companyId));
}
