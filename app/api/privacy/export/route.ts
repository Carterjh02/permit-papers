import {NextResponse} from "next/server";
import {getVerifiedSession} from "@/lib/security/session";
import {prisma} from "@/lib/prisma";
import {safeCsvCell} from "@/lib/security/rules";
import {consumeLimit} from "@/lib/security/throttle";
const companySelect={name:true,companyCode:true,email:true,phone:true,address:true,addressStreet:true,addressCity:true,addressState:true,addressZip:true,website:true,licenseNumber:true,qualifierName:true,descOfImprov:true,businessTaxReceipt:true,roofingLicenseNumber:true,roofingQualifierName:true,roofingDescOfImprov:true,roofingBusinessTaxReceipt:true,mechanicalLicenseNumber:true,mechanicalQualifierName:true,mechanicalDescOfImprov:true,electricLicenseNumber:true,electricQualifierName:true,electricDescOfImprov:true,companyContactName:true,companyContactEmail:true,companyContactPhone:true,createdAt:true,updatedAt:true} as const;
const jobSelect={id:true,jobNumber:true,crmNumber:true,status:true,title:true,customerName:true,customerEmail:true,customerPhone:true,customerAddress:true,customerCity:true,customerState:true,customerZip:true,municipality:true,yearBuilt:true,taxFolioNumber:true,legalDescription:true,lotNumber:true,blockNumber:true,subdivision:true,buildingNumber:true,unitNumber:true,jobValue:true,description:true,jobTypes:true,roofingJobValue:true,mechanicalJobValue:true,electricJobValue:true,roofingDescOfImprov:true,mechanicalDescOfImprov:true,electricDescOfImprov:true,createdBy:true,createdAt:true,updatedAt:true} as const;
const companyKeys=Object.keys(companySelect) as (keyof typeof companySelect)[];
const jobKeys=(Object.keys(jobSelect) as (keyof typeof jobSelect)[]).filter(k=>k!=="id");
const fmt=(v:unknown)=>v instanceof Date?v.toISOString():Array.isArray(v)?v.join("; "):v;
export async function GET(){
  const session=await getVerifiedSession(true);
  if(!session)return NextResponse.json({error:"Sign in required."},{status:401});
  if(session.user.role!=="admin"||!session.user.companyId)return NextResponse.json({error:"Company administrator required."},{status:403});
  if(!(await consumeLimit("export",session.user.id,5,3600)))return NextResponse.json({error:"Try again later."},{status:429});
  const companyId=session.user.companyId;
  const company=await prisma.company.findUnique({where:{id:companyId},select:companySelect});
  if(!company)return NextResponse.json({error:"Company not found."},{status:404});
  const keys=["record_type",...companyKeys.map(k=>"company_"+k),...jobKeys.map(k=>"job_"+k)];
  const companyValues=companyKeys.map(k=>fmt(company[k]));
  const enc=new TextEncoder();
  const line=(values:unknown[])=>enc.encode(values.map(safeCsvCell).join(",")+"\r\n");
  let cursor:string|undefined;
  const stream=new ReadableStream<Uint8Array>({
    start(c){c.enqueue(enc.encode("\uFEFF"));c.enqueue(line(keys));c.enqueue(line(["company",...companyValues,...Array(jobKeys.length).fill("")]));},
    async pull(c){
      try {
        const jobs=await prisma.job.findMany({where:{companyId},orderBy:{id:"asc"},take:200,...(cursor?{cursor:{id:cursor},skip:1}:{}),select:jobSelect});
        for(const job of jobs)c.enqueue(line(["job",...companyValues,...jobKeys.map(k=>fmt(job[k]))]));
        if(jobs.length<200)c.close();else cursor=jobs.at(-1)!.id;
      }catch(e){c.error(e);}
    }
  });
  return new Response(stream,{headers:{"Content-Type":"text/csv; charset=utf-8","Content-Disposition":"attachment; filename=permitpapers-company-records.csv","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
}
