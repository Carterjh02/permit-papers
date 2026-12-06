import {
  PDFDocument,
  PDFTextField,
  StandardFonts,
} from "pdf-lib";

import { autoMapField, type AutoMappedField } from "@/lib/mapping/autoMapping";
import { parseLegalDescription } from "@/lib/utils/parseLegalDescription";

import {
  analyzeFields,
  createShrinker,
} from "@/lib/pdf/dynamicShrink";

import {
  formatCompanyFields,
  formatJobFields,
  FormattingPreferences,
  CompanyFields,
  JobFields,
} from "@/lib/utils/formatters";

interface FillPdfOptions {
  templateBuffer: Buffer;
  autoMapped: AutoMappedField[];
  fieldMappings?: Record<string, string>;
  company: Record<string, unknown>;
  job: Record<string, unknown>;
  formattingPrefs: FormattingPreferences;
}

function normalize(name: string | null | undefined): string {
  if (!name) return "";
  return String(name).trim().toLowerCase();
}

// The canonical allowlist is also the authority for repeat suffix resolution.
const allowedKeys = new Set([
  // Company
  "company_contact_full",
  "company_name",
  "company_license",
  "company_tax_id",
  "qualifier_name",
  "company_contact",
  "company_phone",
  "company_email",
  "company_name_address",
  "company_address_full",
  "company_address_city_state_zip",
  "company_suite",
  "company_address_street",
  "company_address_city",
  "company_address_state",
  "company_address_zip",
  "company_address_city_state_zip",
  "desc_of_improvement",
  "desc_of_improv",
  "roofing_license_number",
  "roofing_qualifier_name",
  "roofing_desc_of_improv",
  "roofing_business_tax_receipt",
  "mech_license_number",
  "mech_qualifier_name",
  "mech_desc_of_improv",
  "elec_license_number",
  "elec_qualifier_name",
  "elec_desc_of_improv",
  "cc_name",
  "cc_phone",
  "cc_email",

  // Customer / Job
  "customer_name",
  "customer_phone",
  "customer_phone1",
  "customer_phone2",
  "customer_email",
  "customer_name_address",
  "customer_address_full",
  "customer_address_street",
  "customer_address_city",
  "customer_address_state",
  "customer_address_zip",
  "customer_tax_folio",
  "job_price",
  "job_number",
  "crm_number",
  "municipality",
  "year_built",
  "job_type",
  "subdivision",
  "customer_address_city_state_zip",
  "customer_address_city_zip",
  "roofing_job_price",
  "mech_job_price",
  "elec_job_price",
  "legal_description",

  // Legal description boxes
  ...Array.from({ length: 20 }, (_, i) => `customer_tax_folio${i + 1}`),

  // Abbreviation dictionary fields
  "lot",
  "block",
  "bldg",
  "unit",
  "tract",
  "parcel",
  "sec",
  "twp",
  "rng",
  "folio",
]);

/** Resolve only known keys; preserve numbered phone/folio segments before repeats. */
function splitFieldName(name: string) {
  const normalized = normalize(name);
  if (allowedKeys.has(normalized)) return { base: normalized, suffix: null };

  const hash = normalized.match(/^(.+)#(\d+)$/);
  if (hash && allowedKeys.has(hash[1])) {
    return { base: hash[1], suffix: hash[2] };
  }

  const bare = normalized.match(/^(.+?)(\d+)$/);
  if (bare && allowedKeys.has(bare[1]) &&
      bare[1] !== "customer_phone" && bare[1] !== "customer_tax_folio") {
    return { base: bare[1], suffix: bare[2] };
  }
  // Never strip arbitrary suffixes or guess unknown segmented identifiers.
  return { base: normalized, suffix: null };
}


export async function fillPdf({
  templateBuffer,
  autoMapped,
  fieldMappings = {},
  company,
  job,
  formattingPrefs,
}: FillPdfOptions): Promise<Uint8Array> {

  // ============================================================
  // 1. Load PDF + Base Font
  // ============================================================
  const pdfDoc = await PDFDocument.load(templateBuffer);
  const form = pdfDoc.getForm();

  let baseFont;
  switch (formattingPrefs.documentFont) {
    case "times":
      baseFont = await pdfDoc.embedStandardFont(StandardFonts.TimesRoman);
      break;
    case "georgia":
      baseFont = await pdfDoc.embedStandardFont(StandardFonts.TimesRoman);
      break;
    case "roboto":
      baseFont = await pdfDoc.embedStandardFont(StandardFonts.Helvetica);
      break;
    default:
      baseFont = await pdfDoc.embedStandardFont(StandardFonts.Helvetica);
  }

  const fieldMetaMap = analyzeFields(form.getFields());
  const shrinker = createShrinker(pdfDoc, baseFont, fieldMetaMap);

  // Resolve saved text mappings to canonical names without renaming the actual PDF fields.
  // Legacy mapping UI stored these four aliases; keep them compatible.
  const legacyAliases: Record<string, string> = {
    phone: "company_phone", email: "company_email", address_full: "company_address_full",
    customer_adddress_zip: "customer_address_zip",
    "job.customername": "customer_name", "job.customerphone": "customer_phone",
    "job.customeremail": "customer_email", "job.customeraddress": "customer_address_street",
    "job.customercity": "customer_address_city", "job.customerstate": "customer_address_state",
    "job.customerzip": "customer_address_zip", "job.jobvalue": "job_price",
    "job.legaldescription": "legal_description", "job.taxfolionumber": "customer_tax_folio",
    "company.name": "company_name", "company.phone": "company_phone", "company.email": "company_email",
    "company.licensenumber": "company_license", "company.qualifiername": "qualifier_name",
    "company.address": "company_address_full",
  };
  const pdfFields = form.getFields().map((f) => {
    const explicit = Object.prototype.hasOwnProperty.call(fieldMappings, f.getName()) ? normalize(fieldMappings[f.getName()]) : "";
    const originalName = normalize(f.getName());
    const fullName = normalize(explicit ? (legacyAliases[explicit] ?? explicit) : originalName);
    const { base, suffix } = splitFieldName(fullName);
  
    return {
      raw: f,
      originalName,
      fullName,
      baseName: base,
      suffix,
    };
  });  

  // ============================================================
  // 2. Apply Formatting Preferences (simple fields ONLY)
  // ============================================================
  const companyCamel: CompanyFields = {
    name: String(company["company_name"] ?? ""),
    qualifierName: String(company["qualifier_name"] ?? ""),
    addressStreet: String(company["company_address_street"] ?? ""),
    addressCity: String(company["company_address_city"] ?? ""),
    addressState: String(company["company_address_state"] ?? ""),
    addressZip: String(company["company_address_zip"] ?? ""),
    address: String(company["company_address_full"] ?? ""),
    phone: String(company["company_phone"] ?? ""),
    email: String(company["company_email"] ?? ""),
    descOfImprov: String(company["desc_of_improv"] ?? ""),
    businessTaxReceipt: String(company["company_tax_id"] ?? ""),
    licenseNumber: String(company["company_license"] ?? ""),
    roofingLicenseNumber: String(company["roofing_license_number"] ?? ""),
    roofingQualifierName: String(company["roofing_qualifier_name"] ?? ""),
    roofingDescOfImprov: String(company["roofing_desc_of_improv"] ?? ""),
    roofingBusinessTaxReceipt: String(company["roofing_business_tax_receipt"] ?? ""),
    mechanicalLicenseNumber: String(company["mech_license_number"] ?? ""),
    mechanicalQualifierName: String(company["mech_qualifier_name"] ?? ""),
    mechanicalDescOfImprov: String(company["mech_desc_of_improv"] ?? ""),
    electricLicenseNumber: String(company["elec_license_number"] ?? ""),
    electricQualifierName: String(company["elec_qualifier_name"] ?? ""),
    electricDescOfImprov: String(company["elec_desc_of_improv"] ?? ""),
    companyContactName: String(company["cc_name"] ?? ""),
    companyContactPhone: String(company["cc_phone"] ?? ""),
    companyContactEmail: String(company["cc_email"] ?? ""),
    companyCode: String(company["company_code"] ?? ""),
  };
  
  const formattedCompany = formatCompanyFields(companyCamel, formattingPrefs);
  
  const formattedJob = formatJobFields(
    job as JobFields,
    formattingPrefs
  );

  const formattedCompanyIndexed = formattedCompany as Record<string, unknown>;
  const formattedJobIndexed = formattedJob as Record<string, unknown>;
  const companyIndexed = company as Record<string, unknown>;
  const jobIndexed = job as Record<string, unknown>;

  // Invalid historical mapping entries must not break already-canonical PDFs.
  // Otherwise expose an invalid mapping as a generation failure rather than a blank field.
  for (const field of pdfFields) {
    if (!(field.raw instanceof PDFTextField) || !Object.prototype.hasOwnProperty.call(fieldMappings, field.raw.getName()) ||
        !normalize(fieldMappings[field.raw.getName()]) || allowedKeys.has(field.baseName)) continue;
    const original = splitFieldName(field.originalName);
    if (!allowedKeys.has(original.base)) throw new Error(`Unsupported canonical field mapping for ${field.raw.getName()}: ${field.baseName}`);
    console.warn("Ignoring unsupported mapping for existing canonical field", field.raw.getName());
    field.fullName = field.originalName;
    field.baseName = original.base;
    field.suffix = original.suffix;
  }

  // Resolve auto-mapping using the same canonical names as the strict pass.
  // Keep the physical PDF names intact so each independent field keeps its own geometry.
  const activeKeys = new Set(pdfFields.map(field => field.baseName));
  const canonicalMappings = new Map<string, AutoMappedField>();
  for (const mapping of autoMapped) {
    const original = normalize(mapping.fieldName);
    const { base } = splitFieldName(original);
    if (!allowedKeys.has(base) || !activeKeys.has(base)) continue;
    // Rebuild source/key for suffix aliases; keep the original mapping for exact keys.
    const canonical = original === base ? mapping : autoMapField(base);
    if (canonical && (original === base || !canonicalMappings.has(base))) canonicalMappings.set(base, canonical);
  }
  // A repeat-only template or an explicitly mapped field may have no unsuffixed
  // auto-mapping entry. Derive its mapping from the resolved canonical key.
  for (const key of activeKeys) {
    if (!allowedKeys.has(key) || canonicalMappings.has(key)) continue;
    const mapping = autoMapField(key);
    if (mapping) canonicalMappings.set(key, mapping);
  }

  // Preserve the existing auto-pass as a value fallback, but size only the final
  // value. The strict/compound pass below still has the same precedence as before.
  const autoValues = new Map<string, string>();
  for (const [normalized, mapping] of canonicalMappings) {
    let value = "";

    if (mapping.source === "company") {
      value = String(
        formattedCompanyIndexed[mapping.key] ??
        formattedCompanyIndexed[normalize(mapping.key)] ??
        companyIndexed[mapping.key] ??
        companyIndexed[normalize(mapping.key)] ??
        ""
      );
    } else if (mapping.source === "job") {
      // mapping.key = "address_street"
      // fieldName = "customer_address_street"
    
      const camelKey = mapping.key === "address_street"
        ? "customerAddress"
        : mapping.key.startsWith("address_")
          ? "customerAddress"
          : "customer" + mapping.key.charAt(0).toUpperCase() + mapping.key.slice(1);
    
      value = String(
        formattedJobIndexed[camelKey] ??
        jobIndexed[normalized] ??
        ""
      );
    }

    if (value) autoValues.set(normalized, value);
  }

  // ============================================================
  // 5. PARSE LEGAL DESCRIPTION (unchanged)
  // ============================================================
  const legalDescriptionRaw = String(job["legal_description"] ?? "");
  const parsedLegal = parseLegalDescription(legalDescriptionRaw);

  // ============================================================
  // 6. STRICT AUTO-FILL (compound fields use RAW values)
  // ============================================================
  for (const { raw: field, baseName } of pdfFields) {
    const normalizedName = normalize(baseName);
    if (!allowedKeys.has(normalizedName)) continue;

    let value: string | number | null | undefined = null;

    // -------------------------
    // Company Contact Full (RAW)
    // -------------------------
    if (normalizedName === "company_contact_full") {
      value = [
        company["company_name"],
        company["company_address_full"],
        company["company_phone"],
      ]
        .map((v) => String(v ?? "").trim())
        .filter(Boolean)
        .join(", ");
    }

    // -------------------------
    // Company Name + Address (RAW)
    // -------------------------
    else if (normalizedName === "company_name_address") {
      value = [
        company["company_name"],
        company["company_address_street"],
        company["company_address_city"],
        company["company_address_state"],
        company["company_address_zip"],
      ]
        .map((v) => String(v ?? "").trim())
        .filter(Boolean)
        .join(", ");
    }

    // -------------------------
    // Customer Name + Address (RAW)
    // -------------------------
    else if (normalizedName === "customer_name_address") {
      value = [
        job["customer_name"],
        job["customer_address_full"],
      ]
        .map((v) => String(v ?? "").trim())
        .filter(Boolean)
        .join(", ");
    }

    // -------------------------
    // Customer Full Address (RAW)
    // -------------------------
    else if (normalizedName === "customer_address_full") {
      value = [
        job["customer_address_street"],
        job["customer_address_city"],
        job["customer_address_state"],
        job["customer_address_zip"],
      ]
        .map((v) => String(v ?? "").trim())
        .filter(Boolean)
        .join(", ");
    }

    // -------------------------
    // Company Full Address (RAW)
    // -------------------------
    else if (normalizedName === "company_address_full") {
      value = [
        company["company_address_street"],
        company["company_address_city"],
        company["company_address_state"],
        company["company_address_zip"],
      ]
        .map((v) => String(v ?? "").trim())
        .filter(Boolean)
        .join(", ");
    }

    // -------------------------
    // Company Address City, State, Zip (RAW)
    // -------------------------
    else if (normalizedName === "company_address_city_state_zip") {
      value = [
        company["company_address_city"],
        company["company_address_state"],
        company["company_address_zip"],
      ]
        .map((v) => String(v ?? "").trim())
        .filter(Boolean)
        .join(", ");
    }

    // -------------------------
    // Description of Improvement (RAW override logic)
    // -------------------------
    else if (
      normalizedName === "desc_of_improvement" ||
      normalizedName === "desc_of_improv"
    ) {
      const jobVal = String(job["desc_of_improvement"] ?? job["desc_of_improv"] ?? "").trim();
      const companyVal = String(company["desc_of_improvement"] ?? company["desc_of_improv"] ?? "").trim();

      value = jobVal || companyVal || "";
    }

    // -------------------------
    // Mechanical Contractor (RAW)
    // -------------------------
    else if (normalizedName === "mech_license_number")
      value = String(company["mech_license_number"] ?? "");
    else if (normalizedName === "mech_qualifier_name")
      value = String(company["mech_qualifier_name"] ?? "");
    else if (normalizedName === "mech_desc_of_improv")
      value = String(company["mech_desc_of_improv"] ?? "");

    // -------------------------
    // Electrical Contractor (RAW)
    // -------------------------
    else if (normalizedName === "elec_license_number")
      value = String(company["elec_license_number"] ?? "");
    else if (normalizedName === "elec_qualifier_name")
      value = String(company["elec_qualifier_name"] ?? "");
    else if (normalizedName === "elec_desc_of_improv")
      value = String(company["elec_desc_of_improv"] ?? "");

    // -------------------------
    // Company Contact (RAW)
    // -------------------------
    else if (normalizedName === "cc_name")
      value = String(company["cc_name"] ?? "");
    else if (normalizedName === "cc_phone")
      value = String(company["cc_phone"] ?? "");
    else if (normalizedName === "cc_email")
      value = String(company["cc_email"] ?? "");

    // -------------------------
    // Legal Description Components (RAW)
    // -------------------------
    else if (normalizedName === "lot") value = parsedLegal.lot;
    else if (normalizedName === "block") value = parsedLegal.block;
    else if (normalizedName === "bldg") value = parsedLegal.building;
    else if (normalizedName === "unit") value = parsedLegal.unit;
    else if (normalizedName === "tract") value = parsedLegal.tract;
    else if (normalizedName === "parcel") value = parsedLegal.parcel;
    else if (normalizedName === "sec") value = parsedLegal.section;
    else if (normalizedName === "twp") value = parsedLegal.township;
    else if (normalizedName === "rng") value = parsedLegal.range;
    else if (normalizedName === "folio") value = parsedLegal.folio;

    // -------------------------
    // Job Price (RAW)
    // -------------------------
    else if (normalizedName === "job_price") {
      value = String(job["job_price"] ?? "");
    }
    
    else if (normalizedName === "roofing_job_price") {
      value = String(job["roofing_job_price"] ?? "");
    }
    
    else if (normalizedName === "mech_job_price") {
      value = String(job["mech_job_price"] ?? "");
    }
    
    else if (normalizedName === "elec_job_price") {
      value = String(job["elec_job_price"] ?? "");
    }

    // -------------------------
    // Customer Phone Split (RAW)
    // -------------------------
    else if (normalizedName === "customer_phone1" || normalizedName === "customer_phone2") {
      const rawPhone = String(job["customer_phone"] ?? "").replace(/\D/g, "");

      if (rawPhone.length === 10) {
        const area = rawPhone.slice(0, 3);
        const prefix = rawPhone.slice(3, 6);
        const line = rawPhone.slice(6);

        if (normalizedName === "customer_phone1") {
          value = area;
        } else {
          value = `${prefix}-${line}`;
        }
      } else {
        // fallback: leave blank if phone is invalid
        value = "";
      }
    }

    // -------------------------
    // Tax Folio Split Boxes (RAW)
    // -------------------------
    else if (normalizedName.startsWith("customer_tax_folio")) {
      const full = String(job["customer_tax_folio"] ?? "").trim();

      const parts = full
        .split(/[-\s/]+/)
        .map((p) => p.trim())
        .filter(Boolean);

      if (normalizedName === "customer_tax_folio") {
        value = full;
      } else {
        const index = parseInt(
          normalizedName.replace("customer_tax_folio", ""),
          10
        );
        value = !isNaN(index) ? parts[index - 1] ?? "" : "";
      }
    }
    // -------------------------
    // Default: simple fields use formatted values
    // -------------------------
    else {
      const raw =
        formattedCompanyIndexed[normalizedName] ??
        formattedJobIndexed[normalizedName] ??
        companyIndexed[normalizedName] ??
        jobIndexed[normalizedName] ??
        null;
    
      // Narrow unknown → string | number | null | undefined
      if (
        typeof raw === "string" ||
        typeof raw === "number" ||
        raw === null ||
        raw === undefined
      ) {
        value = raw;
      } else {
        // Handles {} or any other non‑primitive
        value = String(raw ?? "");
      }
    }
    
    if (value == null || value === "") value = autoValues.get(normalizedName);
    if (value == null || value === "") continue;

    if (field instanceof PDFTextField) {
      await shrinker(field, String(value));
    }
  }    

  // ============================================================
  // 7. Save PDF
  // ============================================================
  return await pdfDoc.save();
}
