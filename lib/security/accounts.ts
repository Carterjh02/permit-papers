import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { assignedRole, canManageCompany, validateCredentials, type Actor } from "./rules";

export async function createAccount(actor:Actor, input:{username:string;email:string|null;password:string;role:unknown;companyId:string|null}, masterDashboard=false) {
  const role=assignedRole(actor,input.role,masterDashboard);
  if (actor.role==="admin" && input.companyId && input.companyId!==actor.companyId) throw new Error("Invalid company or access denied.");
  // Master accounts have no tenant. Admin/user must have an existing authorized tenant.
  const companyId=role==="master"?null:actor.role==="admin"?actor.companyId:input.companyId;
  if (role!=="master" && (!companyId || !canManageCompany(actor,companyId) || !(await prisma.company.findUnique({where:{id:companyId},select:{id:true}})))) throw new Error("Invalid company or access denied.");
  validateCredentials(input.username,input.password,input.email);
  const passwordHash=await bcrypt.hash(input.password,12);
  return prisma.user.create({data:{username:input.username.trim(),email:input.email,passwordHash,role,companyId,activeCompanyId:companyId},select:{id:true,username:true,role:true,companyId:true}});
}
