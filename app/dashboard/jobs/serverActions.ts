"use server";

import { prisma } from "@/lib/prisma";
import { supabaseServer } from "@/lib/supabaseServer";
import { downloadTemplate, templateSource, templateWhere } from "@/lib/documents/templateStorage";
import { generateDocument } from "@/lib/documents/generateDocument";
import { canonicalData } from "@/lib/documents/canonicalData";
import { eligibilityInclude, selectEligible } from "@/lib/documents/documentAccess";
import { requirePrivateCompanyStorage } from "@/lib/documents/privateStorage";
import { XLSX_MIME } from "@/lib/documents/excel";
import { uploadPdf } from "@/lib/uploadPdf";
import { getServerSession } from "next-auth";
import { revalidatePath } from "next/cache";
import { authOptions } from "@/app/api/auth/[...nextauth]/auth-options";
import { redirect, notFound } from "next/navigation";
import { formatJobFields, formatCompanyFields, CompanyFields } from "@/lib/utils/formatters";
import { parseCustomerSnippet } from "@/lib/customerSnippet";
import { loadPreferences } from "@/lib/preferences/loadPreferences";
import { FormattingPreferences } from "@/lib/utils/formatters";
import { ParsedPAData } from "@/lib/propertyAppraiser/types";

/* -----------------------------------------------------------
   GENERATE PREVIEWS
----------------------------------------------------------- */
export async function generatePreviews(jobId: string) {

  const job = await prisma.job.findUnique({
    where: { id: jobId },
    include: { company: true, documents: true },
  });

  if (!job) throw new Error("Job not found.");

  const session = await getServerSession(authOptions);
  if (!session || !(session.user.role === "master" || session.user.companyId === job.companyId)) throw new Error("Forbidden.");
  const companyCode = job.company.companyCode;
  const jobNumber = job.jobNumber;

  for (const doc of job.documents) {
    try {
      const sourceReference = doc.templateSourcePath ?? doc.templatePath;
      if (!sourceReference) throw new Error("Document source path is missing.");
      const { bucket, path } = templateSource(sourceReference, companyCode);
      await prisma.jobDocument.update({where: {id: doc.id}, data: {generationStatus: "GENERATING", generationError: null, templateOutputPath: null, templateSignedUrl: null}});
      const records = await prisma.formTemplate.findMany({ where: templateWhere(bucket, path), include: eligibilityInclude(job.companyId) });
      const template = selectEligible(records, bucket, path, job.company, doc.templateId);
      if (records.length > 1 && !template) throw new Error("Multiple template records match the source; resolve duplicate metadata.");
      const buffer = await downloadTemplate(bucket, path);
      const format = template?.documentFormat ?? "PDF";
      if (template?.companyOwnerId) await requirePrivateCompanyStorage();
      const values = canonicalData(job, job.company);
      const mappings = format === "XLSX" ? template?.excelMappings : (template?.mappings ?? []).map(mapping => ({targetType: "pdfField", field: mapping.pdfFieldName, canonicalKey: mapping.mappedTo}));

      // Load formatting preferences for this company
      const prefs = await loadPreferences({
        userId: job.createdBy,
        companyId: job.companyId,
      });

      const formattingPrefs: FormattingPreferences = {
        addressFormat: prefs.companyPrefs?.defaultAddressFormat ?? "usps",
        addressCase: prefs.companyPrefs?.defaultAddressCase ?? "title",
        nameFormat: prefs.companyPrefs?.defaultNameFormat ?? "first-last",
        nameCase: prefs.companyPrefs?.defaultNameCase ?? "title",
        phoneFormat: prefs.companyPrefs?.defaultPhoneFormat ?? "parentheses",
        documentFont: prefs.companyPrefs?.defaultDocumentFont ?? "inter",
      };
  
      // 3. Build company + job data (formatted)
      const companyCamel: CompanyFields = {
        name: job.company.name ?? undefined,
        qualifierName: job.company.qualifierName ?? undefined,
        addressStreet: job.company.addressStreet ?? undefined,
        addressCity: job.company.addressCity ?? undefined,
        addressState: job.company.addressState ?? undefined,
        addressZip: job.company.addressZip ?? undefined,
        address: job.company.address ?? undefined,
        phone: job.company.phone ?? undefined,
        email: job.company.email ?? undefined,
        descOfImprov: job.company.descOfImprov ?? undefined,
        businessTaxReceipt: job.company.businessTaxReceipt ?? undefined,
        licenseNumber: job.company.licenseNumber ?? undefined,
        companyCode: job.company.companyCode ?? undefined,
      };
      
      // Apply formatting preferences
      const formattedCompany = formatCompanyFields(companyCamel, formattingPrefs);
      
      // Build snake_case companyData for fillPdf
      const companyData = {
        company_name: formattedCompany.name ?? "",
        company_license: formattedCompany.licenseNumber ?? "",
        company_tax_id: formattedCompany.businessTaxReceipt ?? "",
        qualifier_name: formattedCompany.qualifierName ?? "",
        company_phone: formattedCompany.phone ?? "",
        company_email: formattedCompany.email ?? "",
        company_address_street: formattedCompany.addressStreet ?? "",
        company_address_city: formattedCompany.addressCity ?? "",
        company_address_state: formattedCompany.addressState ?? "",
        company_address_zip: formattedCompany.addressZip ?? "",
        company_address_full: [
          formattedCompany.addressStreet,
          formattedCompany.addressCity,
          formattedCompany.addressState,
          formattedCompany.addressZip,
        ]
          .filter(Boolean)
          .join(", "),
        desc_of_improv: formattedCompany.descOfImprov ?? "",
        roofing_license_number: values.roofing_license_number, roofing_qualifier_name: values.roofing_qualifier_name,
        roofing_desc_of_improv: values.roofing_desc_of_improv, roofing_business_tax_receipt: values.roofing_business_tax_receipt,
        mech_license_number: values.mech_license_number, mech_qualifier_name: values.mech_qualifier_name, mech_desc_of_improv: values.mech_desc_of_improv,
        elec_license_number: values.elec_license_number, elec_qualifier_name: values.elec_qualifier_name, elec_desc_of_improv: values.elec_desc_of_improv,
        cc_name: values.cc_name, cc_phone: values.cc_phone, cc_email: values.cc_email, company_contact: values.company_contact,
      };
  
      const jobData = {
        customer_name: job.customerName ?? "",
        customer_phone: job.customerPhone ?? "",
        customer_email: job.customerEmail ?? "",
        customer_address_street: job.customerAddress ?? "",
        customer_address_city: job.customerCity ?? "",
        customer_address_state: job.customerState ?? "",
        customer_address_zip: job.customerZip ?? "",
        customer_address_full: [
          job.customerAddress,
          job.customerCity,
          job.customerState,
          job.customerZip,
        ]
          .filter(Boolean)
          .join(", "),
        customer_tax_folio: job.taxFolioNumber ?? "",
        legal_description: job.legalDescription ?? "",
        subdivision: job.subdivision ?? "",
        job_price:
          typeof job.jobValue === "number"
            ? `$ ${job.jobValue.toLocaleString("en-US")}`
            : "",
        
          roofing_job_price:
            typeof job.roofingJobValue === "number"
              ? `$ ${job.roofingJobValue.toLocaleString("en-US")}`
              : "",
          
          mech_job_price:
            typeof job.mechanicalJobValue === "number"
              ? `$ ${job.mechanicalJobValue.toLocaleString("en-US")}`
              : "",
          
          elec_job_price:
            typeof job.electricJobValue === "number"
              ? `$ ${job.electricJobValue.toLocaleString("en-US")}`
              : "",
          
        job_number: job.jobNumber ?? "",
        crm_number: values.crm_number, municipality: values.municipality, year_built: values.year_built,
        job_type: values.job_type, customer_address_city_state_zip: values.customer_address_city_state_zip,
        customer_address_city_zip: values.customer_address_city_zip,
        desc_of_improv: job.description ?? "",
      };

      // Preserve the original PDF pipeline; dispatch workbook generation separately.
      const filled = await generateDocument({format, source: buffer, mappings, values,
        pdfData: {company: companyData, job: jobData, formattingPrefs}});
      const extension = format === "XLSX" ? ".xlsx" : ".pdf";
      const safeDocumentName = (doc.templateName.replace(/\.(pdf|xlsx)$/i, "").replace(/\s+/g, "_").replace(/[^a-zA-Z0-9._-]/g, "") || "document") + extension;
      let outputPath: string;
      if (format === "PDF") {
        outputPath = (await uploadPdf({companyCode, jobNumber, documentName: `${doc.id}_${safeDocumentName}`, pdfBytes: filled})).filePath;
      } else {
        outputPath = `${companyCode}/jobs/${jobNumber}/${doc.id}_${safeDocumentName}`;
        const {error} = await supabaseServer.storage.from("companies").upload(outputPath, filled, {upsert: true, contentType: XLSX_MIME});
        if (error) throw new Error("Workbook storage failed: " + error.message);
      }

      // 7. Signed URL
      const { data: signedUrlData, error: signedUrlError } =
        await supabaseServer.storage
          .from("companies")
          .createSignedUrl(outputPath, 60 * 60);
  
      if (signedUrlError) {
        console.error("❌ Signed URL error:", signedUrlError);
      }
  
      const signedUrl = signedUrlData?.signedUrl ?? null;
  
      // 8. Update DB
      await prisma.jobDocument.update({
        where: { id: doc.id },
        data: {
          templateOutputPath: outputPath,
          templateSignedUrl: signedUrl,
          generationStatus: "COMPLETED", generationError: null, generatedAt: new Date(),
        },
      });
    } catch (err) {
      console.error("Document generation failed", { jobId, documentId: doc.id, error: err });
      await prisma.jobDocument.updateMany({where: {id: doc.id, jobId}, data: {generationStatus: "FAILED", generationError: "Generation failed. Verify the source, mappings and storage access; contact support if retry fails.", templateOutputPath: null, templateSignedUrl: null}});
      continue;
    }
  }

  await prisma.job.update({
    where: { id: jobId },
    data: { updatedAt: new Date() },
  });
}

function parsePrice(raw: string | null): number {
  if (!raw) return 0;

  return Number(
    raw
      .replace(/\$/g, "")
      .replace(/\s/g, "")
      .replace(/,/g, "")
  );
}


/* -----------------------------------------------------------
   CREATE MINIMAL JOB
----------------------------------------------------------- */
export async function createMinimalJob(companyId: string, createdBy: string) {
  const session = await getServerSession(authOptions);
  if (!session?.user) throw new Error("Not authenticated.");

  const user = session.user;
  const activeCompanyId = user.role === "master" ? user.activeCompanyId : user.companyId;
  if (activeCompanyId !== companyId || createdBy !== user.username) {
    throw new Error("Not authorized to create a job for this company.");
  }

  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { id: true, companyCode: true },
  });
  if (!company) throw new Error("Company not found.");

  // Lock the company record while allocating the local number. All create paths
  // in this feature use this function, so simultaneous searches cannot collide.
  const job = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT "id" FROM "Company" WHERE "id" = ${companyId} FOR UPDATE
    `;
    const lastJob = await tx.job.findFirst({
      where: { companyId },
      orderBy: { jobNumber: "desc" },
      select: { jobNumber: true },
    });
    return tx.job.create({
      data: {
        companyId,
        jobNumber: (lastJob?.jobNumber ?? 0) + 1,
        createdBy: user.username,
        description: "",
        status: "new",
      },
    });
  });

  const safeCompany = company.companyCode.replace(/[^a-zA-Z0-9-_]/g, "");
  const { error: storageError } = await supabaseServer.storage
    .from("companies")
    .upload(`${safeCompany}/jobs/${job.jobNumber}/.keep`, new Uint8Array(), {
      upsert: true,
      contentType: "text/plain",
    });
  if (storageError) console.error("Minimal job folder initialization:", storageError);

  return {
    id: job.id,
    jobNumber: job.jobNumber,
    companyId: job.companyId,
    companyCode: company.companyCode,
  };
}

interface PADataResultFromEdge {
  county: "broward" | "palmbeach" | "saintlucie" | "miamidade" | "seminole";
  parsed: ParsedPAData;
  jobId: string;
  jobNumber: number;
  companyCode: string;
}

export async function savePADataAction(jobId: string, paData: PADataResultFromEdge) {
  const session = await getServerSession(authOptions);
  if (!session?.user) throw new Error("Not authenticated.");
  const job = await prisma.job.findUnique({ where: { id: jobId } });
  if (!job) notFound();
  const user = session.user;
  const permitted = user.role === "master" ||
    user.companyId === job.companyId ||
    user.activeCompanyId === job.companyId;
  if (!permitted) throw new Error("Not authorized to modify this job.");
  const { parsed } = paData;

  /* -----------------------------------------------------------
     SAVE PARSED DATA DIRECTLY
  ----------------------------------------------------------- */

  await prisma.job.update({
    where: { id: jobId },
    data: {
      customerName: parsed.ownerName ?? null,
      customerAddress: parsed.street ?? null,
      customerCity: parsed.city ?? null,
      customerState: "FL",
      customerZip: parsed.zip ?? null,
      taxFolioNumber: parsed.folio ?? null,
      legalDescription: parsed.legalDescription ?? null,

      // HTML is no longer stored
      paHtmlPath: undefined,
    },
  });

  return {
    ...paData,
    parsed,
  };
}

// CRM snippet OCR is intentionally separate from property-appraiser parsing.
export async function parseCustomerInfo(text: string) {
  return parseCustomerSnippet(text);
}

/* -----------------------------------------------------------
   UPLOAD SNIPPET (supports drag-drop, paste, file upload)
----------------------------------------------------------- */
export async function uploadSnippetImmediately(jobId: string, file: File) {
  const job = await prisma.job.findUnique({
    where: { id: jobId },
    include: { company: true },
  });
  if (!job) throw new Error("Job not found.");
  const session = await getServerSession(authOptions);
  if (!session?.user) throw new Error("Not authenticated.");
  const allowed = session.user.role === "master" ||
    session.user.companyId === job.companyId ||
    session.user.activeCompanyId === job.companyId;
  if (!allowed) throw new Error("Not authorized to upload to this job.");

  const mime =
    file.type && file.type.startsWith("image/") ? file.type : "image/png";

  const buffer = Buffer.from(await file.arrayBuffer());

  const path = `${job.company.companyCode}/jobs/${job.jobNumber}/snippet.png`;

  // Upload snippet
  const { error } = await supabaseServer.storage
    .from("companies")
    .upload(path, buffer, {
      upsert: true,
      contentType: mime,
    });

  if (error) {
    console.error("❌ Supabase upload error:", error);
    throw new Error("Failed to upload snippet.");
  }

  // Generate signed URL for snippet
  const { data: signedUrlData, error: signedUrlError } =
    await supabaseServer.storage
      .from("companies")
      .createSignedUrl(path, 60 * 60);

  if (signedUrlError) {
    console.error("❌ Signed URL error:", signedUrlError);
  }

  const snippetSignedUrl = signedUrlData?.signedUrl ?? null;

  // Download for OCR
  const { data: downloaded, error: downloadError } =
    await supabaseServer.storage.from("companies").download(path);

  if (downloadError || !downloaded) {
    console.error("❌ Supabase download error:", downloadError);
    throw new Error("Failed to download snippet for OCR.");
  }

  const downloadedBuffer = Buffer.from(await downloaded.arrayBuffer());

  // OCR
  const vision = await import("@google-cloud/vision");
  const visionClient = new vision.ImageAnnotatorClient({
    credentials: {
      client_email: process.env.GOOGLE_CLIENT_EMAIL!,
      private_key: process.env.GOOGLE_PRIVATE_KEY!.replace(/\\n/g, "\n"),
    },
    projectId: process.env.GOOGLE_PROJECT_ID!,
  });

  const [result] = await visionClient.textDetection(downloadedBuffer);
  const fullText = result.fullTextAnnotation?.text ?? "";

  const parsed = await parseCustomerInfo(fullText);

  

  // Store the snippet immediately, but do not persist unconfirmed OCR values.
  // The existing job form save action persists the reviewed contact/address data.
  await prisma.job.update({
    where: { id: jobId },
    data: { snippetPath: path, snippetSignedUrl },
  });

  return {
    signedUrl: snippetSignedUrl,
    ocrText: fullText,
    parsed,
    jobNumber: job.jobNumber,
    companyCode: job.company.companyCode,
  };
}

/* -----------------------------------------------------------
   UPDATE JOB
----------------------------------------------------------- */
export async function updateJobAction(formData: FormData) {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");

  const user = session.user;

  const jobId = formData.get("job_id") as string | null;
  const targetId = jobId ?? (formData.get("route_job_id") as string);

  const existing = await prisma.job.findUnique({
    where: { id: targetId },
    include: { company: true },
  });

  if (!existing) notFound();

  const allowed =
    user.role === "master" ||
    user.companyId === existing.companyId;

  if (!allowed) redirect("/dashboard");

  // A job can cover multiple trades. The selected types are stored on the
  // same Job record, while existing per-trade price/description columns remain.
  const rawJobTypes = formData.get("job_types");
  let jobTypes = existing.jobTypes;
  if (rawJobTypes !== null) {
    let incoming: unknown;
    try {
      incoming = JSON.parse(String(rawJobTypes));
    } catch {
      throw new Error("Invalid job types payload.");
    }
    const allowedTrades = new Set(["windowdoor", "roofing", "mechanical", "electric"]);
    if (
      !Array.isArray(incoming) ||
      incoming.length === 0 ||
      !incoming.every((trade): trade is string =>
        typeof trade === "string" && allowedTrades.has(trade)
      )
    ) {
      throw new Error("Select at least one valid job type.");
    }
    jobTypes = Array.from(new Set(incoming));
  }

  const crmNumber = String(formData.get("crm_number") ?? "").trim() || null;
  const status = String(formData.get("job_status") ?? existing.status ?? "new").trim();
  const validStatuses = new Set([
    "open", "new", "prospect", "active", "in-progress", "pending", "on-hold", "completed", "closed",
  ]);
  if (!validStatuses.has(status)) throw new Error("Invalid job status.");

  const raw = {
    customerName: formData.get("customer_name") as string | null,
    customerPhone: formData.get("customer_phone") as string | null,
    customerEmail: formData.get("customer_email") as string | null,
    customerAddress: formData.get("customer_address_street") as string | null,
    customerCity: formData.get("customer_address_city") as string | null,
    customerState: formData.get("customer_address_state") as string | null,
    customerZip: formData.get("customer_address_zip") as string | null,
    legalDescription: formData.get("legal_description") as string | null,
    roofingJobValue: parsePrice(formData.get("roofing_job_price") as string | null),
    mechanicalJobValue: parsePrice(formData.get("mech_job_price") as string | null),
    electricalJobValue: parsePrice(formData.get("elec_job_price") as string | null),
    roofingDescOfImprov: (formData.get("roofing_desc_of_improv") as string | null)?.trim() ?? "",
    mechanicalDescOfImprov: (formData.get("mech_desc_of_improv") as string | null)?.trim() ?? "",
    electricalDescOfImprov: (formData.get("elec_desc_of_improv") as string | null)?.trim() ?? "",
  };

  const templatePaths: unknown = JSON.parse(
    (formData.get("template_paths") as string) ?? "[]"
  );

  const companyDocumentPaths: unknown = JSON.parse(
    (formData.get("company_document_paths") as string) ?? "[]"
  );

  if (!Array.isArray(templatePaths) || !Array.isArray(companyDocumentPaths) ||
      ![...templatePaths, ...companyDocumentPaths].every(path => typeof path === "string")) throw new Error("Invalid document selection.");
  const sources = new Map<string, ReturnType<typeof templateSource>>();
  for (const rawPath of [...templatePaths, ...companyDocumentPaths]) {
    const source = templateSource(rawPath, existing.company.companyCode);
    sources.set(`${source.bucket}/${source.path}`, source);
  }

  const prefs = await loadPreferences({
    userId: existing.createdBy,
    companyId: existing.companyId,
  });
  
  const formattingPrefs: FormattingPreferences = {
    addressFormat: prefs.companyPrefs?.defaultAddressFormat ?? "usps",
    addressCase: prefs.companyPrefs?.defaultAddressCase ?? "title",
    nameFormat: prefs.companyPrefs?.defaultNameFormat ?? "first-last",
    nameCase: prefs.companyPrefs?.defaultNameCase ?? "title",
    phoneFormat: prefs.companyPrefs?.defaultPhoneFormat ?? "parentheses",
    documentFont: prefs.companyPrefs?.defaultDocumentFont ?? "inter",
  };

  const formatted = formatJobFields(
    {
      customerName: raw.customerName ?? undefined,
      customerPhone: raw.customerPhone ?? undefined,
      customerAddress: raw.customerAddress ?? undefined,
      customerCity: raw.customerCity ?? undefined,
      customerState: raw.customerState ?? undefined,
      customerZip: raw.customerZip ?? undefined,
      legalDescription: raw.legalDescription ?? undefined,
    },
    formattingPrefs
  );

  const subdivision = formData.get("subdivision") as string | null;
  const taxFolioNumber = formData.get("customer_tax_folio") as string | null;
  const rawPrice = formData.get("job_price_display") as string | null;

  const jobValue = rawPrice
    ? Number(
      rawPrice
        .replace(/\$/g, "")
        .replace(/\s/g, "")
        .replace(/,/g, "")
    )
  : 0;

  // Preserve the existing project description key used by the form.
  const description =
    (formData.get("desc_of_improvement") as string | null)?.trim() ??
    (formData.get("desc_of_improv") as string | null)?.trim() ?? "";

  const rawYearBuilt = String(formData.get("yearBuilt") ?? "").trim();
  if (rawYearBuilt && (!/^\d{4}$/.test(rawYearBuilt) || Number(rawYearBuilt) < 1000 || Number(rawYearBuilt) > new Date().getFullYear() + 1)) {
    throw new Error("Enter a valid four-digit year built.");
  }
  const yearBuilt = formData.has("yearBuilt") ? (rawYearBuilt ? Number(rawYearBuilt) : null) : undefined;

  // Reconcile selections atomically; keep existing document IDs and remove only deselected rows.
  // Clear output references before regeneration so stale PDFs cannot masquerade as current output.
  await prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT "id" FROM "Job" WHERE "id" = ${targetId} FOR UPDATE`;
    await tx.job.update({
      where: { id: targetId },
      data: {
        yearBuilt,
        municipality: formData.has("municipality") ? String(formData.get("municipality") ?? "").trim() || null : undefined,
        crmNumber,
        status,
        jobTypes,
        customerName: formatted.customerName,
        customerPhone: formatted.customerPhone,
        customerEmail: raw.customerEmail ?? undefined,
        customerAddress: formatted.customerAddress ?? undefined,
        customerCity: formatted.customerCity,
        customerState: formatted.customerState,
        customerZip: formatted.customerZip,
        legalDescription:
          formatted.legalDescription ?? raw.legalDescription ?? undefined,
        subdivision: subdivision ?? undefined,
        taxFolioNumber: taxFolioNumber ?? undefined,
        jobValue,
        roofingJobValue: raw.roofingJobValue,
        mechanicalJobValue: raw.mechanicalJobValue,
        electricJobValue: raw.electricalJobValue,
    
        roofingDescOfImprov: raw.roofingDescOfImprov,
        mechanicalDescOfImprov: raw.mechanicalDescOfImprov,
        electricDescOfImprov: raw.electricalDescOfImprov,
        description,
      },
    });

    const current = await tx.jobDocument.findMany({ where: { jobId: targetId }, orderBy: { createdAt: "asc" } });
    const retained = new Set<string>();
    for (const [reference, source] of sources) {
      const previous = current.find(document => {
        if (retained.has(document.id)) return false;
        try {
          const old = templateSource(document.templateSourcePath ?? document.templatePath ?? "", existing.company.companyCode);
          return `${old.bucket}/${old.path}` === reference;
        } catch { return false; }
      });
      const matches = await tx.formTemplate.findMany({ where: templateWhere(source.bucket, source.path), include: eligibilityInclude(existing.companyId) });
      const template = selectEligible(matches, source.bucket, source.path, existing.company, previous?.templateId);
      const data = {
        templateId: template?.id ?? null,
        templatePath: reference,
        templateSourcePath: reference,
        templateName: template?.name ?? source.path.split("/").pop()!,
        templateOutputPath: null,
        templateSignedUrl: null,
        generationStatus: "PENDING", generationError: null,
      };
      const document = previous
        ? await tx.jobDocument.update({ where: { id: previous.id }, data })
        : await tx.jobDocument.create({ data: { jobId: targetId, ...data } });
      retained.add(document.id);
    }
    await tx.jobDocument.deleteMany({ where: { jobId: targetId, ...(retained.size ? { id: { notIn: [...retained] } } : {}) } });
  }, { timeout: 20000 });

  await generatePreviews(targetId);
  redirect(`/dashboard/jobs/${targetId}/preview`);
}

/* -----------------------------------------------------------
   ADD TEMPLATE TO JOB
----------------------------------------------------------- */
export async function addTemplateAction(jobId: string, path: string) {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");

  const user = session.user;

  const existing = await prisma.job.findUnique({
    where: { id: jobId },
    include: { company: true },
  });

  if (!existing) notFound();

  const allowed =
    user.role === "master" ||
    user.companyId === existing.companyId;

  if (!allowed) redirect("/dashboard");

  const source = templateSource(path, existing.company.companyCode);
  const reference = `${source.bucket}/${source.path}`;
  const created = await prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT "id" FROM "Job" WHERE "id" = ${existing.id} FOR UPDATE`;
    const candidates = await tx.jobDocument.findMany({ where: { jobId: existing.id, OR: [
      { templateSourcePath: reference }, { templatePath: reference },
      { templateSourcePath: source.path }, { templatePath: source.path },
    ] } });
    const previous = candidates.find(document => {
      try { const old = templateSource(document.templateSourcePath ?? document.templatePath ?? "", existing.company.companyCode); return `${old.bucket}/${old.path}` === reference; }
      catch { return false; }
    });
    const matches = await tx.formTemplate.findMany({where: templateWhere(source.bucket, source.path), include: eligibilityInclude(existing.companyId)});
    const template = selectEligible(matches, source.bucket, source.path, existing.company, previous?.templateId);
    if (previous) return previous;
    return tx.jobDocument.create({ data: {
      jobId: existing.id, templateId: template?.id ?? null, templatePath: reference,
      templateSourcePath: reference, templateName: template?.name ?? source.path.split("/").pop()!, templateOutputPath: null, generationStatus: "PENDING",
    } });
  });
  return { id: created.id, templatePath: reference, templateName: created.templateName };
}

/* -----------------------------------------------------------
   REMOVE TEMPLATE FROM JOB
----------------------------------------------------------- */
export async function removeTemplateAction(jobDocumentId: string) {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");

  const doc = await prisma.jobDocument.findUnique({
    where: { id: jobDocumentId },
    include: { job: true },
  });

  if (!doc) return;

  const user = session.user;

  const allowed =
    user.role === "master" ||
    user.companyId === doc.job.companyId;

  if (!allowed) redirect("/dashboard");

  await prisma.jobDocument.delete({
    where: { id: jobDocumentId },
  });
}

/* -----------------------------------------------------------
   DELETE JOB
----------------------------------------------------------- */
export async function deleteJobAction(jobId: string) {
  const session = await getServerSession(authOptions);
  if (!session) throw new Error("Not authenticated");

  const supabase = supabaseServer;

  try {
    // 1. Fetch job + company
    const job = await prisma.job.findUnique({
      where: { id: jobId },
      include: { company: true },
    });

    if (!job) throw new Error("Job not found");
    const allowed = session.user.role === "master" ||
      session.user.companyId === job.companyId;
    if (!allowed) {
      throw new Error("Not authorized to delete this job.");
    }

    const companyCode = job.company.companyCode;
    const jobNumber = job.jobNumber;

    // 2. Correct Supabase folder path (NO 'companies' folder — bucket root)
    const folderPath = `${companyCode}/jobs/${jobNumber}`;

    // 3. List files inside the folder
    const { data: list, error: listError } = await supabase.storage
      .from("companies")
      .list(folderPath);

    if (listError) {
      console.error("❌ Supabase list error:", listError);
    }

    // 4. Delete files if any exist
    if (list && list.length > 0) {
      const filesToDelete = list.map((f: { name: string }) => `${folderPath}/${f.name}`);

      const { error: deleteFilesError } = await supabase.storage
        .from("companies")
        .remove(filesToDelete);

      if (deleteFilesError) {
        console.error("❌ Supabase delete files error:", deleteFilesError);
      }
    }

    // 5. Attempt to delete the folder itself
    const { error: deleteFolderError } = await supabase.storage
      .from("companies")
      .remove([`${folderPath}/`]);

    if (deleteFolderError) {
      console.error("❌ Supabase delete folder error:", deleteFolderError);
    }

    // 6. Delete job documents
    await prisma.jobDocument.deleteMany({
      where: { jobId },
    });

    // 7. Delete job row
    await prisma.job.delete({
      where: { id: jobId },
    });

    // 8. Refresh dashboard
    revalidatePath("/dashboard");

    return { success: true };
  } catch (err) {
    console.error("❌ deleteJobAction error:", err);
    throw err;
  }
}

/* -----------------------------------------------------------
   CREATE JOB (FULL SAVE)
----------------------------------------------------------- */
export async function createJobAction(formData: FormData) {
  const session = await getServerSession(authOptions);
  if (!session?.user) redirect("/login");
  const companyId = String(formData.get("company_id") ?? "");
  if (!companyId) notFound();

  // Creating a job through Save & Preview must allocate the number using the
  // same company-scoped method as OCR or property appraiser search.
  let jobId = String(formData.get("job_id") ?? "");
  if (!jobId) {
    const job = await createMinimalJob(companyId, session.user.username);
    jobId = job.id;
    formData.set("job_id", jobId);
  }

  return updateJobAction(formData);
}
