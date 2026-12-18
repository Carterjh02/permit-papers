import Link from "next/link";
import { redirect } from "next/navigation";
import { getVerifiedSession } from "@/lib/security/session";
import { ArrowLeft } from "lucide-react";
import { validNewCompanyCode } from "@/lib/security/rules";
import { prisma } from "@/lib/prisma";

import {verifyImage} from "@/lib/security/files";
import {requirePrivateCompanyStorage} from "@/lib/documents/privateStorage";
import { supabaseServer } from "@/lib/supabaseServer";
import { formatCompanyFields } from "@/lib/utils/formatters";
import { loadPreferences } from "@/lib/preferences/loadPreferences";
import type { FormattingPreferences } from "@/lib/utils/formatters";
import MasterCompanyForm from "../MasterCompanyForm";
import "../master-companies.css";

export default async function MasterNewCompanyPage() {
  const session = await getVerifiedSession();
  if (!session?.user) redirect("/login");
  if (session.user.role !== "master") redirect("/dashboard");

  async function createCompany(formData: FormData) {
    "use server";

    const currentSession = await getVerifiedSession();
    if (!currentSession?.user) redirect("/login");
    if (currentSession.user.role !== "master") redirect("/dashboard");

    const read = (field: string) => String(formData.get(field) ?? "").trim() || undefined;
    const raw = {
      name: read("company_name"),
      companyCode: read("company_code"),
      email: read("email"),
      phone: read("phone"),
      website: read("website"),
      addressStreet: read("addressStreet"),
      addressCity: read("addressCity"),
      addressState: read("addressState"),
      addressZip: read("addressZip"),
      businessTaxReceipt: read("businessTaxReceipt"),
      licenseNumber: read("licenseNumber"),
      qualifierName: read("qualifier_name"),
      descOfImprov: read("desc_of_improv"),
      roofingLicenseNumber: read("roofingLicenseNumber"),
      roofingQualifierName: read("roofingQualifierName"),
      roofingDescOfImprov: read("roofingDescOfImprov"),
      roofingBusinessTaxReceipt: read("roofingBusinessTaxReceipt"),
      mechanicalLicenseNumber: read("mechanicalLicenseNumber"),
      mechanicalQualifierName: read("mechanicalQualifierName"),
      mechanicalDescOfImprov: read("mechanicalDescOfImprov"),
      electricLicenseNumber: read("electricLicenseNumber"),
      electricQualifierName: read("electricQualifierName"),
      electricDescOfImprov: read("electricDescOfImprov"),
      companyContactName: read("companyContactName"),
      companyContactPhone: read("companyContactPhone"),
      companyContactEmail: read("companyContactEmail"),
    };

    if (!raw.name || !raw.companyCode) {
      throw new Error("Company name and company code are required.");
    }
    raw.companyCode = raw.companyCode.toUpperCase();
    if (!validNewCompanyCode(raw.companyCode)) {
      throw new Error("Company code may contain only letters, numbers, hyphens, and underscores.");
    }

    if (await prisma.company.findFirst({where:{companyCode:{equals:raw.companyCode,mode:"insensitive"}},select:{id:true}})) throw new Error("Company code already exists.");
    const prefs = await loadPreferences({
      userId: currentSession.user.id,
      companyId: null,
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
    ].filter(Boolean).join(", ");

    const created = await prisma.company.create({
      data: {
        name: formatted.name!,
        companyCode: formatted.companyCode!,
        email: formatted.email,
        phone: formatted.phone,
        website: formatted.website,
        address: formattedAddress,
        addressStreet: formatted.addressStreet,
        addressCity: formatted.addressCity,
        addressState: formatted.addressState,
        addressZip: formatted.addressZip,
        businessTaxReceipt: formatted.businessTaxReceipt,
        licenseNumber: formatted.licenseNumber,
        qualifierName: formatted.qualifierName,
        descOfImprov: formatted.descOfImprov,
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
        logoUrl: null,
      },
    });

        // Keep the existing storage structure and creation behavior.
    const basePrefix = created.companyCode;
    const folderPaths = [
      `${basePrefix}/.keep`,
      `${basePrefix}/logos/.keep`,
      `${basePrefix}/jobs/.keep`,
      `${basePrefix}/documents/.keep`,
    ];
    for (const path of folderPaths) {
      const { error } = await supabaseServer.storage
        .from("companies")
        .upload(path, new Blob([""]), { upsert: true });
      if (error) throw new Error(`Failed to initialize company storage: ${error.message}`);
    }

    const file = formData.get("logo") as File | null;
    let logoUrl: string | null = null;
    if (file && file.size > 0) {
      if (!(file instanceof File) || file.size>3*1024*1024)throw new Error("Logo must be under 3 MB.");
      verifyImage(Buffer.from(await file.arrayBuffer()),file.type,3*1024*1024);
      await requirePrivateCompanyStorage();
      const filePath = `${basePrefix}/logos/logo.png`;
      const { error: uploadError } = await supabaseServer.storage
        .from("companies")
        .upload(filePath, file, { upsert: true });
      if (uploadError) throw new Error(`Logo upload failed: ${uploadError.message}`);

      const { data: signed, error: signedError } = await supabaseServer.storage
        .from("companies")
        .createSignedUrl(filePath, 60 * 60 * 24 * 365);
      if (signedError || !signed?.signedUrl) throw new Error("Unable to create company logo URL.");
      logoUrl = signed.signedUrl;
    }


    if (logoUrl) await prisma.company.update({where:{id:created.id},data:{logoUrl}});
    redirect("/master/companies");
  }

  return (
    <div className="mc-page">
      <section className="master-hero mc-hero">
        <div className="master-hero-content">
          <p className="master-eyebrow">Companies</p>
          <h1>Add New Company</h1>
          <p>Enter company details, contractor information, and initial account information.</p>
          <span className="master-hero-underline" aria-hidden="true" />
        </div>
        <Link href="/master/companies" className="mc-outline mc-hero-action">
          <ArrowLeft size={19} /> Back to Companies
        </Link>
      </section>

      <MasterCompanyForm mode="create" action={createCompany} />
    </div>
  );
}
