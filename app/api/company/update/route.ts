import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getToken, type GetTokenParams } from "next-auth/jwt";
import { supabaseServer } from "@/lib/supabaseServer";
import { formatCompanyFields } from "@/lib/utils/formatters";
import { loadPreferences } from "@/lib/preferences/loadPreferences";

export async function POST(req: Request) {
  // -----------------------------
  // 1. Auth
  // -----------------------------
  const token = await getToken({
    req: req as unknown as GetTokenParams["req"],
    secret: process.env.NEXTAUTH_SECRET,
  });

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

  if (role === "user") {
    return new NextResponse("Forbidden", { status: 403 });
  }

  // -----------------------------
  // 2. Parse JSON body
  // -----------------------------
  const body = await req.json();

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
