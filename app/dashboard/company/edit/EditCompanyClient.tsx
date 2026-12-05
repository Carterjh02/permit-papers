"use client";

import {
  useRef,
  useState,
  type FormEvent,
  type ChangeEvent,
  type DragEvent,
} from "react";

import Image from "next/image";
import Link from "next/link";

import {
  Building2,
  MapPin,
  Users,
  HardHat,
  ImageIcon,
  FileText,
  CalendarDays,
  CloudUpload,
  Save,
  Info,
} from "lucide-react";

import ContractorTabs, {
  type ContractorField,
} from "./ContractorTabs";

import {
  CompanyHero,
  CompanyCard,
} from "../CompanyUI";

// ============================================================
// TYPES
// ============================================================

interface CompanyForEdit {
  id: string;
  name: string;
  companyCode: string;

  email: string | null;
  phone: string | null;
  website: string | null;

  address: string | null;
  addressStreet: string | null;
  addressCity: string | null;
  addressState: string | null;
  addressZip: string | null;

  licenseNumber: string | null;
  qualifierName: string | null;
  descOfImprov: string | null;
  businessTaxReceipt: string | null;

  roofingLicenseNumber: string | null;
  roofingQualifierName: string | null;
  roofingDescOfImprov: string | null;
  roofingBusinessTaxReceipt: string | null;

  mechanicalLicenseNumber: string | null;
  mechanicalQualifierName: string | null;
  mechanicalDescOfImprov: string | null;

  electricLicenseNumber: string | null;
  electricQualifierName: string | null;
  electricDescOfImprov: string | null;

  companyContactName: string | null;
  companyContactPhone: string | null;
  companyContactEmail: string | null;

  logoUrl: string | null;

  createdAt: Date;
  updatedAt: Date;
}

interface Props {
  company: CompanyForEdit;

  // Preserved for compatibility with edit/page.tsx.
  prefs: unknown;
}

// ============================================================
// FORM DATA
// ============================================================

function initialFormData(company: CompanyForEdit) {
  return {
    name: company.name ?? "",
    email: company.email ?? "",
    phone: company.phone ?? "",
    website: company.website ?? "",

    addressStreet: company.addressStreet ?? "",
    addressCity: company.addressCity ?? "",
    addressState: company.addressState ?? "",
    addressZip: company.addressZip ?? "",

    businessTaxReceipt:
      company.businessTaxReceipt ?? "",

    licenseNumber:
      company.licenseNumber ?? "",

    qualifierName:
      company.qualifierName ?? "",

    descOfImprov:
      company.descOfImprov ?? "",

    roofingLicenseNumber:
      company.roofingLicenseNumber ?? "",

    roofingQualifierName:
      company.roofingQualifierName ?? "",

    roofingDescOfImprov:
      company.roofingDescOfImprov ?? "",

    roofingBusinessTaxReceipt:
      company.roofingBusinessTaxReceipt ?? "",

    mechanicalLicenseNumber:
      company.mechanicalLicenseNumber ?? "",

    mechanicalQualifierName:
      company.mechanicalQualifierName ?? "",

    mechanicalDescOfImprov:
      company.mechanicalDescOfImprov ?? "",

    electricLicenseNumber:
      company.electricLicenseNumber ?? "",

    electricQualifierName:
      company.electricQualifierName ?? "",

    electricDescOfImprov:
      company.electricDescOfImprov ?? "",

    companyContactName:
      company.companyContactName ?? "",

    companyContactPhone:
      company.companyContactPhone ?? "",

    companyContactEmail:
      company.companyContactEmail ?? "",
  };
}

type CompanyDraft =
  ReturnType<typeof initialFormData>;

// ============================================================
// FORM INPUT
// ============================================================

function Field({
  label,
  name,
  value,
  onChange,
  required = false,
  type = "text",
  placeholder,
  readOnly = false,
  className = "",
}: {
  label: string;
  name: string;
  value: string;
  onChange?: (value: string) => void;
  required?: boolean;
  type?: string;
  placeholder?: string;
  readOnly?: boolean;
  className?: string;
}) {
  return (
    <div className={`ppc-form-field ${className}`}>

      <label htmlFor={`company-${name}`}>
        {label}

        {required && (
          <span className="text-red-500">
            {" "}*
          </span>
        )}
      </label>

      <input
        id={`company-${name}`}
        name={name}
        type={type}
        required={required}
        readOnly={readOnly}
        value={value}
        onChange={(event) =>
          onChange?.(event.target.value)
        }
        placeholder={placeholder}
        className="ppc-input"
      />

    </div>
  );
}

// ============================================================
// LOGO CONVERSION
// ============================================================

async function encodeLogo(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => {
      const result = reader.result;

      if (typeof result !== "string") {
        reject(new Error("Could not read logo."));
        return;
      }

      resolve(result.split(",")[1] ?? "");
    };

    reader.onerror = () => {
      reject(new Error("Could not read logo."));
    };

    reader.readAsDataURL(file);
  });
}

// ============================================================
// MAIN COMPONENT
// ============================================================

export default function EditCompanyClient({
  company,
}: Props) {
  const [formData, setFormData] =
    useState<CompanyDraft>(() =>
      initialFormData(company)
    );

  const [logoFile, setLogoFile] =
    useState<File | null>(null);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const fileInputRef =
    useRef<HTMLInputElement>(null);

  // ==========================================================
  // FIELD UPDATES
  // ==========================================================

  function updateField(
    field: keyof CompanyDraft,
    value: string
  ) {
    setFormData((previous) => ({
      ...previous,
      [field]: value,
    }));
  }

  function updateContractor(
    field: ContractorField,
    value: string
  ) {
    setFormData((previous) => ({
      ...previous,
      [field]: value,
    }));
  }

  // ==========================================================
  // LOGO SELECTION
  // ==========================================================

  function selectLogo(file: File | null) {
    if (!file) return;

    const accepted = [
      "image/png",
      "image/jpeg",
      "image/webp",
    ];

    if (!accepted.includes(file.type)) {
      setError(
        "Please select a PNG, JPG, or WebP image."
      );
      return;
    }

    // Base64 JSON uploads must remain small enough for
    // the existing serverless request pipeline.
    if (file.size > 3 * 1024 * 1024) {
      setError("Logo must be 3 MB or smaller.");
      return;
    }

    setError("");
    setLogoFile(file);
  }

  function handleDrop(
    event: DragEvent<HTMLDivElement>
  ) {
    event.preventDefault();

    selectLogo(
      event.dataTransfer.files?.[0] ?? null
    );
  }

  // ==========================================================
  // SAVE ALL FORM DATA
  // ==========================================================

  async function handleSave(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (saving) return;

    setSaving(true);
    setError("");

    try {
      // Every contractor field is already present in
      // formData, including fields from inactive tabs.

      const payload: Record<string, unknown> = {
        ...formData,

        // Company code remains unchanged.
        companyCode: company.companyCode,
      };

      // Only encode and upload a logo when changed.

      if (logoFile) {
        const encoded = await encodeLogo(logoFile);

        payload.logo = {
          data: encoded,
          type: logoFile.type,
        };
      }

      // The existing API applies formatting preferences
      // and maps the values to Prisma Company fields.

      const response = await fetch(
        "/api/company/update",
        {
          method: "POST",

          headers: {
            "Content-Type": "application/json",
          },

          body: JSON.stringify(payload),
        }
      );

      if (!response.ok) {
        const message = await response.text();

        throw new Error(
          message ||
            "Unable to update company information."
        );
      }

      // Reload the company page from the server
      // to show the newly saved Prisma values.

      window.location.assign(
        "/dashboard/company"
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to save company information."
      );
    } finally {
      setSaving(false);
    }
  }

  // ==========================================================
  // FIELD HELPER
  // ==========================================================

  function input(
    field: keyof CompanyDraft,
    label: string,
    options?: {
      required?: boolean;
      type?: string;
      placeholder?: string;
      className?: string;
    }
  ) {
    return (
      <Field
        key={field}
        name={field}
        label={label}
        value={formData[field]}
        onChange={(value) =>
          updateField(field, value)
        }
        {...options}
      />
    );
  }

  // ==========================================================
  // RENDER
  // ==========================================================

  return (
    <div className="ppc">

      <CompanyHero editing />

      <form
        onSubmit={handleSave}
        data-no-global-autosave="true"
      >

        <div className="ppc-page-grid">

          {/* ==================================================
              LEFT COLUMN
             ================================================== */}

          <div className="ppc-main-column">

            {/* COMPANY INFO */}

            <CompanyCard
              title="Company Info"
              icon={Building2}
              id="company-info-section"
            >

              <div className="ppc-fields-grid">

                {input(
                  "name",
                  "Company Name",
                  {
                    required: true,
                    className: "ppc-field-full",
                  }
                )}

                <Field
                  name="companyCode"
                  label="Company Code"
                  value={company.companyCode}
                  readOnly
                  required
                />

                {input(
                  "businessTaxReceipt",
                  "Business Tax Receipt"
                )}

                {input(
                  "email",
                  "Email",
                  { type: "email" }
                )}

                {input(
                  "phone",
                  "Phone",
                  { type: "tel" }
                )}

                {input(
                  "website",
                  "Website",
                  {
                    className: "ppc-field-full",
                    placeholder: "Enter website (optional)",
                  }
                )}

              </div>

            </CompanyCard>

            {/* ADDRESS INFO */}

            <CompanyCard
              title="Address Info"
              icon={MapPin}
              id="company-address-section"
            >

              <div className="ppc-fields-grid">

                {input(
                  "addressStreet",
                  "Street Address",
                  {
                    className: "ppc-field-full",
                  }
                )}

                {input(
                  "addressCity",
                  "City"
                )}

                {input(
                  "addressState",
                  "State"
                )}

                {input(
                  "addressZip",
                  "ZIP",
                  {
                    className: "ppc-field-full-mobile",
                  }
                )}

              </div>

            </CompanyCard>

            {/* COMPANY CONTACT */}

            <CompanyCard
              title="Company Contact"
              icon={Users}
              id="company-contact-section"
            >

              <div className="ppc-fields-grid">

                {input(
                  "companyContactName",
                  "Contact Name"
                )}

                {input(
                  "companyContactPhone",
                  "Contact Phone",
                  { type: "tel" }
                )}

                {input(
                  "companyContactEmail",
                  "Contact Email",
                  {
                    type: "email",
                    className: "ppc-field-full",
                  }
                )}

              </div>

            </CompanyCard>

            {/* CONTRACTOR INFORMATION */}

            <CompanyCard
              title="Contractor Info"
              icon={HardHat}
              id="company-contractor-section"
            >

              <ContractorTabs
                formData={formData}
                onChange={updateContractor}
              />

            </CompanyCard>

          </div>

          {/* ==================================================
              RIGHT COLUMN
             ================================================== */}

          <div className="ppc-side-column">

            {/* COMPANY ASSETS */}

            <CompanyCard
              title="Company Assets"
              icon={ImageIcon}
            >

              <div className="ppc-form-field">

                <label>
                  Company Logo
                </label>

                {company.logoUrl && (
                  <div className="ppc-current-logo">

                    <Image
                      src={company.logoUrl}
                      alt="Current company logo"
                      width={180}
                      height={90}
                      unoptimized
                      className="max-h-20 w-auto object-contain"
                    />

                  </div>
                )}

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="sr-only"
                  onChange={(
                    event: ChangeEvent<HTMLInputElement>
                  ) =>
                    selectLogo(
                      event.target.files?.[0] ?? null
                    )
                  }
                />

                <div
                  className="ppc-upload-zone"
                  onDragOver={(event) =>
                    event.preventDefault()
                  }
                  onDrop={handleDrop}
                >

                  <CloudUpload size={34} />

                  <button
                    type="button"
                    onClick={() =>
                      fileInputRef.current?.click()
                    }
                  >
                    {logoFile
                      ? logoFile.name
                      : "Drag & drop a logo, or click to upload"}
                  </button>

                  <p>
                    PNG, JPG, or WebP (max 3 MB)
                  </p>

                </div>

                {logoFile && (
                  <p className="ppc-upload-note">
                    New logo selected. Click Save Changes
                    to upload it.
                  </p>
                )}

              </div>

            </CompanyCard>

            {/* REQUEST COMPANY DOCUMENTS */}

            <CompanyCard
              title="Request Company Documents"
              icon={FileText}
              action={
                <span
                  title="Document request uploads are not yet connected."
                >
                  <Info size={17} />
                </span>
              }
            >

              <p className="ppc-section-description">
                Company-specific documents can be
                submitted for review and setup.
              </p>

              <div className="ppc-documents-empty">

                <FileText size={35} />

                <strong>
                  Document Requests
                </strong>

                <p>
                  Uploading documents from this page
                  is not yet available.
                </p>

                <span className="ppc-coming-soon">
                  Coming Soon
                </span>

              </div>

            </CompanyCard>

            {/* RECORD DETAILS */}

            <CompanyCard
              title="Record Details"
              icon={CalendarDays}
            >

              <div className="ppc-record-details">

                <div>
                  <span>Created At</span>

                  <strong>
                    {new Date(
                      company.createdAt
                    ).toLocaleDateString()}
                  </strong>
                </div>

                <div>
                  <span>Updated At</span>

                  <strong>
                    {new Date(
                      company.updatedAt
                    ).toLocaleDateString()}
                  </strong>
                </div>

              </div>

            </CompanyCard>

          </div>

        </div>

        {/* ====================================================
            SAVE BAR
           ==================================================== */}

        <div className="ppc-save-bar">

          {error && (
            <p
              role="alert"
              className="ppc-save-error"
            >
              {error}
            </p>
          )}

          <div className="ppc-save-actions">

            <Link
              href="/dashboard/company"
              className="ppc-button-outline"
            >
              Cancel
            </Link>

            <button
              type="submit"
              id="btn-company-save"
              disabled={saving}
              className="ppc-button-primary"
            >
              <Save size={18} />

              {saving
                ? "Saving..."
                : "Save Changes"}
            </button>

          </div>

        </div>

      </form>

    </div>
  );
}