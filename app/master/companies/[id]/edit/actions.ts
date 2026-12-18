"use server";

import { prisma } from "@/lib/prisma";
import { redirect } from "next/navigation";
import {verifyImage} from "@/lib/security/files";
import {requirePrivateCompanyStorage} from "@/lib/documents/privateStorage";
import { supabaseServer } from "@/lib/supabaseServer";
import { formatCompanyFields } from "@/lib/utils/formatters";
import { loadPreferences } from "@/lib/preferences/loadPreferences";
import type { FormattingPreferences } from "@/lib/utils/formatters";
import { getVerifiedSession } from "@/lib/security/session";

export async function updateCompanyAction(formData: FormData) {
  const companyId = formData.get("company_id") as string;


  const raw = {
    name: formData.get("company_name") as string | undefined,
    companyCode: (formData.get("company_code") as string)?.trim() || "",
    email: (formData.get("email") as string) || undefined,
    phone: (formData.get("phone") as string) || undefined,
    addressStreet: (formData.get("addressStreet") as string) || undefined,
    addressCity: (formData.get("addressCity") as string) || undefined,
    addressState: (formData.get("addressState") as string) || undefined,
    addressZip: (formData.get("addressZip") as string) || undefined,
    licenseNumber: (formData.get("licenseNumber") as string) || undefined,
    businessTaxReceipt:
      (formData.get("businessTaxReceipt") as string) || undefined,
    website: (formData.get("website") as string) || undefined,
    descOfImprov: (formData.get("desc_of_improv") as string) || undefined,
    qualifierName: (formData.get("qualifier_name") as string) || undefined,
    roofingLicenseNumber: (formData.get("roofingLicenseNumber") as string) || undefined,
    roofingQualifierName: (formData.get("roofingQualifierName") as string) || undefined,
    roofingDescOfImprov: (formData.get("roofingDescOfImprov") as string) || undefined,
    roofingBusinessTaxReceipt: (formData.get("roofingBusinessTaxReceipt") as string) || undefined,
    mechanicalLicenseNumber: (formData.get("mechanicalLicenseNumber") as string) || undefined,
    mechanicalQualifierName: (formData.get("mechanicalQualifierName") as string) || undefined,
    mechanicalDescOfImprov: (formData.get("mechanicalDescOfImprov") as string) || undefined,
    electricLicenseNumber: (formData.get("electricLicenseNumber") as string) || undefined,
    electricQualifierName: (formData.get("electricQualifierName") as string) || undefined,
    electricDescOfImprov: (formData.get("electricDescOfImprov") as string) || undefined,
    companyContactName: (formData.get("companyContactName") as string) || undefined,
    companyContactPhone: (formData.get("companyContactPhone") as string) || undefined,
    companyContactEmail: (formData.get("companyContactEmail") as string) || undefined,
  };

  // Fetch session again inside the server action
  const session = await getVerifiedSession();
  if (!session?.user) redirect("/login");
  if (session.user.role !== "master") redirect("/dashboard");
  if (!raw.name?.trim() || raw.name.length > 150) throw new Error("Enter a valid company name.");
  
  // Fetch the company again inside the server action
  const company = await prisma.company.findUnique({
    where: { id: companyId },
  });
  if (!company) throw new Error("Company not found");
  if (raw.companyCode !== company.companyCode) throw new Error("Company code is immutable; contact support for a verified storage migration.");
  
  // Now load preferences
  const prefs = await loadPreferences({
    userId: session.user.id,
    companyId: company.id,
  });
  
  const formattingPrefs: FormattingPreferences = {
    addressFormat: prefs.companyPrefs?.defaultAddressFormat ?? "usps",
    addressCase: prefs.companyPrefs?.defaultAddressCase ?? "title",
    nameFormat: prefs.companyPrefs?.defaultNameFormat ?? "first-last",
    nameCase: prefs.companyPrefs?.defaultNameCase ?? "title",
    phoneFormat: prefs.companyPrefs?.defaultPhoneFormat ?? "parentheses",
    documentFont: prefs.companyPrefs?.defaultDocumentFont ?? "inter",
  };

  const formatted = formatCompanyFields(raw, formattingPrefs);

  const formattedAddress = [
    formatted.addressStreet,
    formatted.addressCity,
    formatted.addressState,
    formatted.addressZip,
  ]
    .filter(Boolean)
    .join(", ");

  const basePrefix = company.companyCode;
  const logoPath = `${basePrefix}/logos/logo.png`;
  const file = formData.get("logo") as File | null;
  let logoUrl: string | null = company.logoUrl;

  if (file && file.size > 0) {
      if (!(file instanceof File) || file.size>3*1024*1024)throw new Error("Logo must be under 3 MB.");
      verifyImage(Buffer.from(await file.arrayBuffer()),file.type,3*1024*1024);
      await requirePrivateCompanyStorage();
    const { error: uploadError } = await supabaseServer.storage
      .from("companies")
      .upload(logoPath, file, { upsert: true });
    if (uploadError) throw new Error(`Logo upload failed: ${uploadError.message}`);

    const { data: signed, error: signedError } = await supabaseServer.storage
      .from("companies")
      .createSignedUrl(logoPath, 60 * 60 * 24 * 365);
    if (signedError || !signed?.signedUrl) {
      throw new Error("Could not prepare the uploaded logo URL.");
    }
    logoUrl = signed.signedUrl;
  }

  await prisma.company.update({
    where: { id: companyId },
    data: {
      name: raw.name,

      email: formatted.email,
      phone: formatted.phone,
      address: formattedAddress,
      addressStreet: formatted.addressStreet,
      addressCity: formatted.addressCity,
      addressState: formatted.addressState,
      addressZip: formatted.addressZip,
      licenseNumber: formatted.licenseNumber,
      businessTaxReceipt: formatted.businessTaxReceipt,
      website: formatted.website,
      descOfImprov: formatted.descOfImprov,
      qualifierName: formatted.qualifierName,
      roofingLicenseNumber: formatted.roofingLicenseNumber,
      roofingQualifierName: formatted.roofingQualifierName,
      roofingDescOfImprov: formatted.roofingDescOfImprov,
      roofingBusinessTaxReceipt: formatted.roofingBusinessTaxReceipt,
      mechanicalLicenseNumber: formatted.mechanicalLicenseNumber,
      mechanicalQualifierName: formatted.mechanicalQualifierName,
      mechanicalDescOfImprov: formatted.mechanicalDescOfImprov,
      electricLicenseNumber: formatted.electricLicenseNumber,
      electricQualifierName: formatted.electricQualifierName,
      electricDescOfImprov: formatted.electricDescOfImprov,
      companyContactName: formatted.companyContactName,
      companyContactPhone: formatted.companyContactPhone,
      companyContactEmail: formatted.companyContactEmail,
      logoUrl,
    },
  });

  redirect("/master/companies");
}

export async function deleteCompanyAction(formData: FormData) {
  const session = await getVerifiedSession();
  if (!session?.user) redirect("/login");
  if (session.user.role !== "master") redirect("/dashboard");

  void formData;
  throw new Error("Company deletion requires a verified privacy request and storage cleanup. Use Privacy Requests in the master dashboard.");
}
