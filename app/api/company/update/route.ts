import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getVerifiedSession } from "@/lib/security/session";
import {verifyImage} from "@/lib/security/files";
import {requirePrivateCompanyStorage} from "@/lib/documents/privateStorage";
import { supabaseServer } from "@/lib/supabaseServer";
import { formatCompanyFields } from "@/lib/utils/formatters";
import { loadPreferences } from "@/lib/preferences/loadPreferences";

export async function POST(req: Request) {
  // -----------------------------
  // 1. Auth
  // -----------------------------
  const token = (await getVerifiedSession())?.user;

  if (!token) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  const role = token.role as string;
  const companyId = token.role === "master"
    ? token.activeCompanyId
    : token.companyId;

  if (!companyId) {
    return new NextResponse("No company selected", { status: 400 });
  }

  if (role !== "admin" && role !== "master") {
    return new NextResponse("Forbidden", { status: 403 });
  }

  // -----------------------------
  // 2. Parse JSON body
  // -----------------------------
  const body = await req.json().catch(()=>null);
  if(!body||typeof body!=="object"||Array.isArray(body)||Object.entries(body).some(([k,v])=>k!=="logo" && (typeof v!=="string"&&v!==null || typeof v==="string"&&v.length>4000)))return NextResponse.json({error:"Invalid company fields."},{status:400});

  const currentCompany=await prisma.company.findUnique({where:{id:companyId},select:{companyCode:true}});
  if(!currentCompany)return NextResponse.json({error:"Company not found."},{status:404});
  if(["role","companyId","activeCompanyId","id"].some(k=>Object.hasOwn(body,k)) || (body.companyCode!==undefined && body.companyCode!==currentCompany.companyCode))return NextResponse.json({error:"Company identity is not editable."},{status:400});
  if(!/^[A-Za-z0-9_-][A-Za-z0-9 _-]*$/.test(currentCompany.companyCode))return NextResponse.json({error:"Invalid company storage code. Contact support."},{status:400});
  // -----------------------------
  // 3. Load formatting preferences
  // -----------------------------
  const prefs = await loadPreferences({
    userId: token.id as string,
    companyId,
  });

  const formatted = formatCompanyFields(body, {
    addressFormat: (prefs.companyPrefs?.defaultAddressFormat as "usps" | "full") ?? "usps",
    addressCase: (prefs.companyPrefs?.defaultAddressCase as "title" | "upper") ?? "title",
    nameFormat: (prefs.companyPrefs?.defaultNameFormat as "first-last" | "last-first") ?? "first-last",
    nameCase: (prefs.companyPrefs?.defaultNameCase as "title" | "upper") ?? "title",
    phoneFormat: (prefs.companyPrefs?.defaultPhoneFormat as "parentheses" | "dashes") ?? "parentheses",
    documentFont: (prefs.companyPrefs?.defaultDocumentFont as "inter" | "roboto" | "times" | "georgia") ?? "inter",
  });

  // -----------------------------
  // 4. Handle logo upload
  // -----------------------------
  
  let logoUrl: string | undefined;
  
  if (body.logo) {
    const logo = body.logo as {
      data?: unknown;
      type?: unknown;
    };
  
    const allowedTypes: Record<string, string> = {
      "image/png": "png",
      "image/jpeg": "jpg",
      "image/webp": "webp",
    };
  
    if (
      typeof logo.data !== "string" ||
      typeof logo.type !== "string" ||
      !allowedTypes[logo.type]
    ) {
      return NextResponse.json(
        { error: "Invalid logo upload." },
        { status: 400 }
      );
    }
  
    if((logo.data as string).length>4_300_000)return NextResponse.json({error:"Logo exceeds 3 MB."},{status:400});
    const buffer = Buffer.from(
      logo.data,
      "base64"
    );
  
    if (
      buffer.length === 0 ||
      buffer.length > 3 * 1024 * 1024
    ) {
      return NextResponse.json(
        { error: "Logo must be 3 MB or smaller." },
        { status: 400 }
      );
    }
  
    try{verifyImage(buffer,logo.type,3*1024*1024);await requirePrivateCompanyStorage();}catch{return NextResponse.json({error:"Invalid logo or storage privacy configuration."},{status:400});}
    // Read the company code from the database rather
    // than trusting a path supplied by the browser.
  
    const company = await prisma.company.findUnique({
      where: {
        id: companyId as string,
      },
      select: {
        companyCode: true,
      },
    });
  
    if (!company) {
      return NextResponse.json(
        { error: "Company not found." },
        { status: 404 }
      );
    }
  
    const extension = allowedTypes[logo.type];
  
    const logoPath =
      `${company.companyCode}/logos/logo.${extension}`;
  
    const blob = new Blob(
      [new Uint8Array(buffer)],
      { type: logo.type }
    );
  
    const { error: uploadError } =
      await supabaseServer.storage
        .from("companies")
        .upload(logoPath, blob, {
          upsert: true,
          contentType: logo.type,
        });
  
    if (uploadError) {
      console.error(
        "Company logo upload failed:",
        uploadError
      );
  
      return NextResponse.json(
        { error: "Company logo upload failed." },
        { status: 500 }
      );
    }
  
    const { data: signed, error: signedError } =
      await supabaseServer.storage
        .from("companies")
        .createSignedUrl(
          logoPath,
          60 * 60 * 24 * 365
        );
  
    if (signedError || !signed?.signedUrl) {
      return NextResponse.json(
        {
          error:
            "Logo uploaded, but its preview URL could not be generated.",
        },
        { status: 500 }
      );
    }
  
    logoUrl = signed.signedUrl;
  }

  // -----------------------------
  // 5. Update company
  // -----------------------------
  await prisma.company.update({
    where: { id: companyId },
    data: {
      name: formatted.name,
      email: formatted.email,
      phone: formatted.phone,
      website: formatted.website,

      address: [
        formatted.addressStreet,
        formatted.addressCity,
        formatted.addressState,
        formatted.addressZip,
      ]
        .filter(Boolean)
        .join(", "),

      addressStreet: formatted.addressStreet,
      addressCity: formatted.addressCity,
      addressState: formatted.addressState,
      addressZip: formatted.addressZip,

      // Window / Door Contractor
      licenseNumber: formatted.licenseNumber,
      qualifierName: formatted.qualifierName,
      descOfImprov: formatted.descOfImprov,
      businessTaxReceipt: formatted.businessTaxReceipt,

      // Roofing Contractor
      roofingLicenseNumber: formatted.roofingLicenseNumber,
      roofingQualifierName: formatted.roofingQualifierName,
      roofingDescOfImprov: formatted.roofingDescOfImprov,
      roofingBusinessTaxReceipt: formatted.roofingBusinessTaxReceipt,

      // Mechanical Contractor
      mechanicalLicenseNumber: formatted.mechanicalLicenseNumber,
      mechanicalQualifierName: formatted.mechanicalQualifierName,
      mechanicalDescOfImprov: formatted.mechanicalDescOfImprov,

      // Electrical Contractor
      electricLicenseNumber: formatted.electricLicenseNumber,
      electricQualifierName: formatted.electricQualifierName,
      electricDescOfImprov: formatted.electricDescOfImprov,

      // Company Contact
      companyContactName: formatted.companyContactName,
      companyContactPhone: formatted.companyContactPhone,
      companyContactEmail: formatted.companyContactEmail,

      ...(logoUrl && { logoUrl }),
    },
  });

  // -----------------------------
  // 6. Return success (client handles redirect)
  // -----------------------------
  return NextResponse.json({ success: true });
}
