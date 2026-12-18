"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import type { Company } from "@prisma/client";
import {
  Building2,
  Check,
  CloudUpload,
  FileText,
  HardHat,
  Image as ImageIcon,
  Info,
  MapPin,
  Save,
  ShieldCheck,
  Trash2,
  UsersRound,
} from "lucide-react";
import CompanyDocumentsPanel from "./[id]/edit/CompanyDocumentsPanel";

type Trade = "window" | "roofing" | "mechanical" | "electrical";

interface Props {
  mode: "create" | "edit";
  company?: Company;
  action: (formData: FormData) => Promise<void>;
  deleteAction?: (formData: FormData) => Promise<void>;
  createdLabel?: string;
  updatedLabel?: string;
}

const states = [
  "AL", "AK", "AZ", "AR", "CA", "CO", "CT", "DE", "FL", "GA", "HI", "ID",
  "IL", "IN", "IA", "KS", "KY", "LA", "ME", "MD", "MA", "MI", "MN", "MS",
  "MO", "MT", "NE", "NV", "NH", "NJ", "NM", "NY", "NC", "ND", "OH", "OK",
  "OR", "PA", "RI", "SC", "SD", "TN", "TX", "UT", "VT", "VA", "WA", "WV",
  "WI", "WY", "DC",
];

const trades: { id: Trade; label: string }[] = [
  { id: "window", label: "Window / Door Contractor" },
  { id: "roofing", label: "Roofing Contractor" },
  { id: "mechanical", label: "Mechanical Contractor" },
  { id: "electrical", label: "Electrical Contractor" },
];

function Field({
  name,
  label,
  value,
  type = "text",
  required = false,
  placeholder,
  className = "",
  readOnly = false,
}: {
  name: string;
  label: string;
  value?: string | null;
  type?: string;
  required?: boolean;
  placeholder?: string;
  className?: string;
  readOnly?: boolean;
}) {
  return (
    <label className={`mc-field ${className}`}>
      <span>{label}{required && <b aria-label="required"> *</b>}</span>
      <input
        name={name}
        type={type}
        defaultValue={value ?? ""}
        placeholder={placeholder}
        required={required}
        readOnly={readOnly}
        className="mc-input"
      />
    </label>
  );
}

function Card({
  title,
  icon: Icon,
  children,
  className = "",
}: {
  title: string;
  icon: typeof Building2;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`mc-card ${className}`}>
      <header className="mc-card-heading">
        <Icon size={23} strokeWidth={1.9} aria-hidden="true" />
        <h2>{title}</h2>
      </header>
      <div className="mc-card-body">{children}</div>
    </section>
  );
}

function TradeFields({
  name,
  prefix,
  company,
  showBusinessTaxReceipt,
}: {
  name: Trade;
  prefix: string;
  company?: Company;
  showBusinessTaxReceipt: boolean;
}) {
  // Each trade is always mounted, including inactive trades. This ensures
  // values remain in FormData when users switch between trade tabs.
  const licenseKey = prefix ? `${prefix}LicenseNumber` : "licenseNumber";
  const qualifierKey = prefix ? `${prefix}QualifierName` : "qualifierName";
  const descriptionKey = prefix ? `${prefix}DescOfImprov` : "descOfImprov";
  const receiptKey = prefix ? `${prefix}BusinessTaxReceipt` : "businessTaxReceipt";
  const get = (key: string): string => {
    if (!company) return "";
    const value = (company as unknown as Record<string, unknown>)[key];
    return typeof value === "string" ? value : "";
  };
  return (
    <div className="mc-trade-fields" data-trade-fields={name}>
      <div className="mc-grid mc-grid-2">
        <Field name={licenseKey} label="License Number" value={get(licenseKey)} />
        <Field name={qualifierKey === "qualifierName" ? "qualifier_name" : qualifierKey} label="Qualifier Name" value={get(qualifierKey)} />
      </div>
      <label className="mc-field">
        <span>Description of Improvement</span>
        <textarea
          name={descriptionKey === "descOfImprov" ? "desc_of_improv" : descriptionKey}
          defaultValue={get(descriptionKey)}
          rows={3}
          placeholder="Enter description of improvement"
          className="mc-input mc-textarea"
        />
      </label>
      {showBusinessTaxReceipt && (
        <Field name={receiptKey} label="Business Tax Receipt" value={get(receiptKey)} />
      )}
    </div>
  );
}

export default function MasterCompanyForm({
  mode,
  company,
  action,
  deleteAction,
  createdLabel,
  updatedLabel,
}: Props) {
  const [trade, setTrade] = useState<Trade>("window");
  const [logoFile, setLogoFile] = useState("");
  const editing = mode === "edit";

  return (
    <div className="mc-form-content">
      <div className="mc-form-layout">
        <form id="master-company-form" action={action} className="mc-form-column">
          {editing && company && (
            <>
              <input type="hidden" name="company_id" value={company.id} />
              <input type="hidden" name="existing_company_code" value={company.companyCode} />
            </>
          )}

          <Card title="Company Info" icon={Building2}>
            <div className="mc-stack">
              <Field name="company_name" label="Company Name" value={company?.name} required />
              <div className="mc-grid mc-grid-2">
                <Field name="company_code" label="Company Code" value={company?.companyCode} required readOnly={editing} />
                <Field name="businessTaxReceipt" label="Business Tax Receipt" value={company?.businessTaxReceipt} />
              </div>
              <div className="mc-grid mc-grid-2">
                <Field name="email" type="email" label="Email" value={company?.email} />
                <Field name="phone" type="tel" label="Phone" value={company?.phone} />
              </div>
              <Field name="website" label="Website" type="url" value={company?.website} placeholder="https://example.com (optional)" />
            </div>
          </Card>

          <Card title="Address Info" icon={MapPin}>
            <div className="mc-stack">
              <Field name="addressStreet" label="Street Address" value={company?.addressStreet} />
              <div className="mc-grid mc-grid-3">
                <Field name="addressCity" label="City" value={company?.addressCity} />
                <label className="mc-field">
                  <span>State</span>
                  <select name="addressState" defaultValue={company ? (company.addressState ?? "") : "FL"} className="mc-input">
                    <option value="">Select state</option>
                    {states.map((state) => <option key={state} value={state}>{state}</option>)}
                    {company?.addressState && !states.includes(company.addressState) && (
                      <option value={company.addressState}>{company.addressState}</option>
                    )}
                  </select>
                </label>
                <Field name="addressZip" label="ZIP" value={company?.addressZip} />
              </div>
            </div>
          </Card>

          <Card title="Company Contact" icon={UsersRound}>
            <div className="mc-stack">
              <div className="mc-grid mc-grid-2">
                <Field name="companyContactName" label="Contact Name" value={company?.companyContactName} placeholder="Contact name" />
                <Field name="companyContactPhone" label="Contact Phone" type="tel" value={company?.companyContactPhone} placeholder="Contact phone" />
              </div>
              <Field name="companyContactEmail" label="Contact Email" type="email" value={company?.companyContactEmail} placeholder="Contact email" />
            </div>
          </Card>

          <Card title="Contractor Info" icon={HardHat}>
            <div className="mc-trade-tabs" role="tablist" aria-label="Contractor type">
              {trades.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={trade === item.id}
                  onClick={() => setTrade(item.id)}
                  className={`mc-trade-tab${trade === item.id ? " mc-trade-tab-active" : ""}`}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <div className="mc-trade-panels">
              <div role="tabpanel" style={{ display: trade === "window" ? "block" : "none" }}>
                <TradeFields name="window" prefix="" company={company} showBusinessTaxReceipt={false} />
              </div>
              <div role="tabpanel" style={{ display: trade === "roofing" ? "block" : "none" }}>
                <TradeFields name="roofing" prefix="roofing" company={company} showBusinessTaxReceipt />
              </div>
              <div role="tabpanel" style={{ display: trade === "mechanical" ? "block" : "none" }}>
                <TradeFields name="mechanical" prefix="mechanical" company={company} showBusinessTaxReceipt={false} />
              </div>
              <div role="tabpanel" style={{ display: trade === "electrical" ? "block" : "none" }}>
                <TradeFields name="electrical" prefix="electric" company={company} showBusinessTaxReceipt={false} />
              </div>
            </div>
          </Card>
        </form>

        <aside className="mc-aside-column">
          <Card title="Company Assets" icon={ImageIcon}>
            <p className="mc-aside-label">Company Logo</p>
            {company?.logoUrl && (
              <div className="mc-current-logo">
                <Image src={company.logoUrl} alt={`${company.name} logo`} width={260} height={100} unoptimized />
                <span>Current logo</span>
              </div>
            )}
            <label className="mc-upload-zone">
              <CloudUpload size={37} strokeWidth={1.8} aria-hidden="true" />
              <strong>{logoFile || (editing ? "Choose a replacement logo" : "Upload a company logo")}</strong>
              <small>Choose a PNG, JPG, or SVG image</small>
              <input
                name="logo"
                form="master-company-form"
                type="file"
                accept="image/png,image/jpeg,image/svg+xml"
                aria-label="Upload company logo"
                onChange={(event) => setLogoFile(event.currentTarget.files?.[0]?.name ?? "")}
              />
            </label>
          </Card>

          <Card title="Company Documents" icon={FileText}>
            <p className="mc-aside-description">
              Review company-specific documents and upload supporting files using the document manager.
            </p>
            {company ? (
              <CompanyDocumentsPanel companyCode={company.companyCode} />
            ) : (
              <div className="mc-unavailable">
                <CloudUpload size={29} aria-hidden="true" />
                <strong>Available after creation</strong>
                <span>Create the company first to activate its document folder.</span>
              </div>
            )}
            <div className="mc-doc-note">
              <Info size={17} aria-hidden="true" />
              <span>Documents are stored in the company&apos;s existing Supabase folder.</span>
            </div>
          </Card>

          <Card title="Record Details" icon={ShieldCheck}>
            {editing ? (
              <div className="mc-record-details">
                <div><span>Created At</span><strong>{createdLabel ?? "—"}</strong></div>
                <div><span>Updated At</span><strong>{updatedLabel ?? "—"}</strong></div>
              </div>
            ) : (
              <p className="mc-aside-description">Creation and modification dates will appear after the company is saved.</p>
            )}
          </Card>
        </aside>
      </div>

      <div className="mc-save-bar">
        <Link href="/master/companies" className="mc-outline">Cancel</Link>
        <button className="mc-primary" type="submit" form="master-company-form">
          {editing ? <><Check size={19} /> Save Changes</> : <><Save size={19} /> Create Company</>}
        </button>
      </div>

      {editing && company && deleteAction && (
        <form
          action={deleteAction}
          className="mc-delete-form"
          onSubmit={(event) => {
            if (!window.confirm(`Permanently delete ${company.name}? This action cannot be undone.`)) {
              event.preventDefault();
            }
          }}
        >
          <input type="hidden" name="company_id" value={company.id} />
          <button className="mc-danger" type="submit"><Trash2 size={18} /> Delete Company</button>
          <span>Only delete a company after verifying its jobs, documents, and users have been handled.</span>
        </form>
      )}
    </div>
  );
}
