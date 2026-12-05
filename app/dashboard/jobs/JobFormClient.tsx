"use client";

import { useState, useRef } from "react";
import FolderBrowserPanel from "@/app/components/FolderBrowserPanel";
import { useToast } from "@/app/components/ToastProvider";
import Image from "next/image";
import type { ParsedPAData } from "@/lib/propertyAppraiser/types";
import { detectCounty } from "@/lib/propertyAppraiser/detectCounty";
import { normalizeAddress } from "@/lib/propertyAppraiser/normalizeAddress";
import {
  BriefcaseBusiness, UserRound, MapPin, FileText, Paperclip, Search,
  UploadCloud, Plus, PenTool, FolderOpen, ArrowRight, Save,
} from "lucide-react";
import "./JobPages.css";

/* ---------------------------------------------------------
   EditableField
--------------------------------------------------------- */
type JobFormState = {
  customer_name: string;
  customer_phone: string;
  customer_email: string;
  customer_address_full: string;
  customer_address_street: string;
  customer_address_city: string;
  customer_address_state: string;
  customer_address_zip: string;
  customer_tax_folio: string;
  legal_description: string;
  municipality: string;
  yearBuilt: string;
};

const EditableField = ({
  label,
  ocrValue,
  name,
  form,
  setForm,
}: {
  label: string;
  ocrValue?: string;
  name: keyof JobFormState;
  form: JobFormState;
  setForm: React.Dispatch<React.SetStateAction<JobFormState>>;
}) => {
  const [open, setOpen] = useState(false);
  const [manualValue, setManualValue] = useState(form[name] ?? "");

  return (
    <div className="border border-[var(--border-color)] rounded-md bg-[var(--card-bg)]">
      <div className="flex justify-between items-center px-[var(--row-padding-x)] py-[var(--row-padding-y)] bg-[var(--card-bg)] border-b border-[var(--border-color)]">
        <div>
          <strong>{label}:</strong>{" "}
          <span className="text-[var(--text-color)]">{ocrValue || "—"}</span>
        </div>
        <button
          type="button"
          onClick={() => setOpen(!open)}
          className="text-[length:var(--base-font-size)] text-blue-500 hover:underline"
        >
          {open ? "Close" : "Edit"}
        </button>
      </div>

      {open && (
        <div className="p-3">
          <input
            type="text"
            name={name}
            value={manualValue}
            onChange={(e) => {
              const v = e.target.value;
              setManualValue(v);

              setForm((prev) => ({
                ...prev,
                [name]: v,
              }));
            }}
            placeholder={`Enter ${label.toLowerCase()}`}
            className="w-full border border-[var(--border-color)] rounded p-2 bg-[var(--input-bg)] text-[var(--text-color)]"
          />
        </div>
      )}
    </div>
  );
};

type JobFormMode = "create" | "edit";

interface JobFormClientProps {
  mode: JobFormMode;
  jobId?: string;
  companyCode: string;
  initialJob?: {
    municipality?: string | null;
    yearBuilt?: number | null;
    sketchUrl?: string | null;
    customerName?: string | null;
    customerPhone?: string | null;
    customerEmail?: string | null;
    customerAddress?: string | null;
    customerCity?: string | null;
    customerState?: string | null;
    customerZip?: string | null;
    legalDescription?: string | null;
    taxFolioNumber?: string | null;
    jobValue?: number | null;
    roofingJobValue?: number | null;
    mechanicalJobValue?: number | null;
    electricJobValue?: number | null;
    roofingDescOfImprov?: string | null;
    mechanicalDescOfImprov?: string | null;
    electricDescOfImprov?: string | null;
    crmNumber?: string | null;
    jobTypes?: string[] | null;
    status?: string | null;
    description?: string | null;
    snippetPath?: string | null;
    snippetSignedUrl?: string | null;
    companyId?: string;
    createdBy?: string;
    jobNumber?: number;
  };
  initialTemplates: {
    id: string;
    templateName: string;
    templatePath: string;
  }[];
  onSave: (formData: FormData) => Promise<void>;
  onAddTemplate?: (
    jobId: string,
    paths: string[]
  ) => Promise<{ id: string; templatePath: string; templateName: string }[]>;
  onRemoveTemplate?: (jobDocumentId: string) => Promise<void> | void;
  onCreateMinimalJob: (
    companyId: string,
    createdBy: string
  ) => Promise<{ id: string; jobNumber: number; companyId: string; companyCode: string }>;
  onUploadSnippet: (
    jobId: string,
    file: File
  ) => Promise<{
    publicUrl?: string | null;
    ocrText?: string;
    parsed?: {
      name?: string;
      phone?: string;
      email?: string;
      address?: string;
      city?: string;
      state?: string;
      zip?: string;
      folio?: string;
    };
    jobNumber: number;
    companyCode: string;
  }>;

}

interface PaSearchPayload {
  address?: string;
  city?: string;
  state?: string;
  zip?: string;
  folio?: string;
  county?: string;
}

// The existing Job fields already store separate values/descriptions for each trade.
// Keep these identifiers aligned with the project-detail field names and Prisma jobTypes.
const JOB_TRADES = [
  { id: "windowdoor", label: "Window / Door" },
  { id: "roofing", label: "Roofing" },
  { id: "mechanical", label: "Mechanical" },
  { id: "electric", label: "Electrical" },
] as const;

type JobTrade = (typeof JOB_TRADES)[number]["id"];

function getInitialJobTypes(job?: JobFormClientProps["initialJob"]): JobTrade[] {
  const stored = (job?.jobTypes ?? []).filter(
    (value): value is JobTrade => JOB_TRADES.some((trade) => trade.id === value)
  );
  if (stored.length) return Array.from(new Set(stored));

  // Legacy records predate the jobTypes column. Infer existing trade values
  // so old jobs do not silently lose their project types when edited.
  const inferred: JobTrade[] = [];
  if (job?.jobValue != null || job?.description?.trim()) inferred.push("windowdoor");
  if (job?.roofingJobValue != null || job?.roofingDescOfImprov?.trim()) inferred.push("roofing");
  if (job?.mechanicalJobValue != null || job?.mechanicalDescOfImprov?.trim()) inferred.push("mechanical");
  if (job?.electricJobValue != null || job?.electricDescOfImprov?.trim()) inferred.push("electric");
  return inferred.length ? inferred : ["windowdoor"];
}

export default function JobFormClient({
  mode,
  jobId,
  companyCode,
  initialJob,
  initialTemplates,
  onSave,
  onAddTemplate,
  onRemoveTemplate,
  onCreateMinimalJob,
  onUploadSnippet,
}: JobFormClientProps) {
  const { showToast } = useToast();

  /* ---------------------------------------------------------
     LOCAL JOB ID
  --------------------------------------------------------- */
  const [localJobId, setLocalJobId] = useState(jobId ?? null);
  const [showPasteHint, setShowPasteHint] = useState(false);

  const [showPaSearch, setShowPaSearch] = useState(false);
  const [showPaConfirm, setShowPaConfirm] = useState(false);

  const [paSearchPayload, setPaSearchPayload] =
    useState<PaSearchPayload | null>(null);
  const [sketchUrl, setSketchUrl] = useState<string | null>(initialJob?.sketchUrl ?? null);
  const [sketchWarning, setSketchWarning] = useState<string | null>(null);
  const [paResult, setPaResult] = useState<ParsedPAData | null>(null);

  const [jobMeta, setJobMeta] = useState({
    jobNumber: initialJob?.jobNumber ?? null,
    companyCode: companyCode,
  });

  // A single customer/job may include several kinds of work. Each selected
  // trade has its own values and description, but shares the customer data.
  const [selectedJobTypes, setSelectedJobTypes] = useState<JobTrade[]>(() =>
    getInitialJobTypes(initialJob)
  );
  const [activeTab, setActiveTab] = useState<JobTrade>(() =>
    getInitialJobTypes(initialJob)[0]
  );

  const toggleJobType = (trade: JobTrade) => {
    const alreadySelected = selectedJobTypes.includes(trade);
    if (alreadySelected && selectedJobTypes.length === 1) {
      showToast("Select at least one job type.");
      return;
    }
    const next = alreadySelected
      ? selectedJobTypes.filter((item) => item !== trade)
      : JOB_TRADES.map((item) => item.id).filter(
          (item) => item === trade || selectedJobTypes.includes(item)
        );
    setSelectedJobTypes(next);
    if (!next.includes(activeTab)) setActiveTab(next[0]);
    if (!alreadySelected) setActiveTab(trade);
  };

/* Price formatting helpers */
const formatWithCommas = (value: string) => {
  const numeric = value.replace(/[^\d.]/g, "");
  if (!numeric) return "";
  const parts = numeric.split(".");
  parts[0] = Number(parts[0]).toLocaleString("en-US");
  return `$ ${parts.join(".")}`;
};

const finalizePrice = (value: string) => {
  const numeric = value.replace(/[^0-9.]/g, "");
  if (!numeric) return "";
  const parts = numeric.split(".");
  if (parts.length > 1) {
    let decimals = parts[1];
    decimals = decimals.slice(0, 2).padEnd(2, "0");
    parts[1] = decimals;
  }
  return `$ ${Number(parts[0]).toLocaleString("en-US")}` +
    (parts[1] ? `.${parts[1]}` : "");
};

  function applyPaToForm(pa: ParsedPAData | null) {
    if (!pa) return;

    setForm((prev) => {
      const updated = { ...prev };
  
      updated.municipality = pa.municipality ?? "";
      updated.yearBuilt = pa.yearBuilt == null ? "" : String(pa.yearBuilt);
      // Owner Name
      if (pa.ownerName) {
        updated.customer_name = pa.ownerName;
      }
  
      // Street / City / ZIP
      if (pa.street) {
        updated.customer_address_street = pa.street;
      }
      if (pa.city) {
        updated.customer_address_city = pa.city;
      }
  
      // Florida is always the state
      updated.customer_address_state = "FL";
  
      if (pa.zip) {
        updated.customer_address_zip = pa.zip;
      }
  
      // Folio / Parcel ID
      if (pa.folio) {
        updated.customer_tax_folio = pa.folio;
      }
  
      // Legal Description
      if (pa.legalDescription) {
        updated.legal_description = pa.legalDescription.trim();
      }
  
      return updated;
    });
  }

  type JobContext = {
    id: string;
    jobNumber: number;
    companyId: string;
    companyCode: string;
  };

  // Share a single creation promise across OCR, PA, document selection and save.
  const jobContextRef = useRef<Promise<JobContext> | null>(null);

  const ensureJobContext = async (): Promise<JobContext> => {
    if (jobContextRef.current) return jobContextRef.current;
    if (localJobId) {
      const jobNumber = jobMeta.jobNumber ?? initialJob?.jobNumber;
      if (jobNumber == null || !initialJob?.companyId) {
        throw new Error("Existing job metadata is incomplete.");
      }
      const context = {
        id: localJobId,
        jobNumber,
        companyId: initialJob.companyId,
        companyCode: jobMeta.companyCode,
      };
      jobContextRef.current = Promise.resolve(context);
      return context;
    }
    if (!initialJob?.companyId || !initialJob?.createdBy) {
      throw new Error("Missing company details for minimal job creation.");
    }
    const request = onCreateMinimalJob(initialJob.companyId, initialJob.createdBy)
      .then((created) => {
        const context = {
          id: created.id,
          jobNumber: created.jobNumber,
          companyId: created.companyId,
          companyCode: created.companyCode,
        };
        setLocalJobId(context.id);
        setJobMeta({ jobNumber: context.jobNumber, companyCode: context.companyCode });
        return context;
      })
      .catch((error) => {
        jobContextRef.current = null;
        throw error;
      });
    jobContextRef.current = request;
    return request;
  };

  const ensureJobExists = async () => (await ensureJobContext()).id;

  const [paSearching, setPaSearching] = useState(false);
  const paSearchInFlightRef = useRef(false);

  // OCR and manual search use the SAME validated, numbered request.
  async function runPropertyAppraiserSearch(payload: PaSearchPayload) {
    if (paSearchInFlightRef.current) return;

    const address = normalizeAddress((payload.address ?? "").trim());
    const city = (payload.city ?? "").trim();
    const state = (payload.state ?? "").trim().toUpperCase();
    const zip = (payload.zip ?? "").trim();
    if (!address || !city || !state || !/^\d{5}(?:-\d{4})?$/.test(zip)) {
      showToast("Enter a complete street address, city, state and valid ZIP before searching.");
      return;
    }
    if (state !== "FL") {
      showToast("Property appraiser searches currently support Florida addresses.");
      return;
    }
    const county = payload.county || detectCounty({ address, city, state, zip });
    if (!county) {
      showToast("Could not determine the county. Check the address and ZIP code.");
      return;
    }

    paSearchInFlightRef.current = true;
    setPaSearching(true);
    try {
      const context = await ensureJobContext();
      const response = await fetch("/api/property-appraiser/search", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ county, address, city, state, zip, jobId: context.id }),
      });
      const data: { error?: string; parsed?: ParsedPAData; sketchUrl?: string | null } = await response.json();
      if (!response.ok || !data.parsed) throw new Error(data.error ?? "No property information returned.");
      setPaResult(data.parsed);
      setSketchUrl(data.sketchUrl ?? null);
      setSketchWarning(data.parsed.sketchWarning ?? null);
      setShowOcrModal(false);
      setShowPaSearch(false);
      setShowPaConfirm(true);
      showToast("Property appraiser data loaded successfully.");
    } catch (error) {
      console.error("Property appraiser search failed:", error);
      showToast(error instanceof Error ? error.message : "Property appraiser search failed.");
    } finally {
      paSearchInFlightRef.current = false;
      setPaSearching(false);
    }
  }

  /* ---------------------------------------------------------
     UI STATE
  --------------------------------------------------------- */
  const [showBrowser, setShowBrowser] = useState(false);
  const [templates, setTemplates] = useState(initialTemplates);

  const [companyDocs, setCompanyDocs] = useState<string[]>([]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [snippetUrl, setSnippetUrl] = useState<string | null>(
    initialJob?.snippetSignedUrl ?? null
  );

  /* ---------------------------------------------------------
     OCR STATE
  --------------------------------------------------------- */
  const [ocrText, setOcrText] = useState<string | null>(null);
  const [ocrParsed, setOcrParsed] = useState<{
    name?: string;
    phone?: string;
    email?: string;
    address?: string;
    city?: string;
    state?: string;
    zip?: string;
    folio?: string;
  } | null>(null);
  const [snippetExtraFields, setSnippetExtraFields] = useState({
    phone: "",
    email: "",
  });  
  const [showOcrModal, setShowOcrModal] = useState(false);
  const [form, setForm] = useState({
    customer_name: initialJob?.customerName ?? "",
    customer_phone: initialJob?.customerPhone ?? "",
    customer_email: initialJob?.customerEmail ?? "",
    customer_address_street: initialJob?.customerAddress ?? "",
    customer_address_full: "",
    customer_address_city: initialJob?.customerCity ?? "",
    customer_address_state: initialJob?.customerState ?? "",
    customer_address_zip: initialJob?.customerZip ?? "",
    customer_tax_folio: initialJob?.taxFolioNumber ?? "",
    legal_description: initialJob?.legalDescription ?? "",
    municipality: initialJob?.municipality ?? "",
    yearBuilt: initialJob?.yearBuilt == null ? "" : String(initialJob.yearBuilt),
  });

  /* ---------------------------------------------------------
     SNIPPET UPLOAD
  --------------------------------------------------------- */
  const handleSnippetUpload = async (file: File | null) => {
    if (!file) return;
  
    try {
      const id = await ensureJobExists();
  
      showToast(
        <div className="text-[length:var(--base-font-size)] font-medium text-gray-700">
          Uploading snippet…
        </div>,
        { duration: 3000 }
      );
  
      const { publicUrl, ocrText, parsed, jobNumber, companyCode } =
      await onUploadSnippet(id, file);

      setJobMeta(prev => ({
        ...prev,
        jobNumber,
        companyCode,
      }));
      
      // Always update snippet preview immediately
      if (publicUrl) setSnippetUrl(`${publicUrl}${publicUrl.includes("?") ? "&" : "?"}t=${Date.now()}`);
  
      // Store OCR text + parsed fields
      setOcrText(ocrText ?? null);
      setOcrParsed(parsed ?? null);
  
      // Always open OCR modal when parsed exists
      if (parsed) {
        requestAnimationFrame(() => setShowOcrModal(true));
      }
  
      showToast(
        <div className="text-[length:var(--base-font-size)] font-medium text-green-700">
          Snippet uploaded successfully.
        </div>,
        { duration: 3000 }
      );
    } catch (err) {
      console.error(err);
      showToast(
        <div className="text-[length:var(--base-font-size)] font-medium text-red-700">
          Failed to upload snippet.
        </div>,
        { duration: 3000 }
      );
    }
  };

  /* ---------------------------------------------------------
     TEMPLATE SELECTION
  --------------------------------------------------------- */
  const handleSelectTemplate = async (paths: string[]) => {
    const cleanPaths = paths.map((path) => path.replace(/\\/g, "/"))
      .filter((path) => !templates.some((template) => template.templatePath === path));
    if (!cleanPaths.length) { setShowBrowser(false); return; }
    try {
      const id = await ensureJobExists();
      if (!onAddTemplate) throw new Error("Document selection is unavailable.");
      const createdDocuments = await onAddTemplate(id, cleanPaths);
      setTemplates((previous) => {
        const next = [...previous];
        for (const document of createdDocuments) {
          if (!next.some((item) => item.templatePath === document.templatePath)) {
            next.push(document);
          }
        }
        return next;
      });
      setShowBrowser(false);
    } catch (error) {
      console.error(error);
      showToast("Unable to add documents to this job.");
    }
  };

  const handleRemove = async (templateId: string) => {
    try {
      if (onRemoveTemplate) await onRemoveTemplate(templateId);
      setTemplates((previous) => previous.filter((item) => item.id !== templateId));
    } catch (error) {
      console.error(error);
      showToast("Unable to remove document.");
    }
  };

  /* ---------------------------------------------------------
     COMPANY DOCUMENTS SELECTION
---------------------------------------------------------- */
const handleSelectCompanyDocs = async (paths: string[]) => {
  const cleanPaths = paths.map((p) => p.replace(/\\/g, "/"));

  await ensureJobExists();

  setCompanyDocs((prev) => {
    const next = [...prev];
    for (const p of cleanPaths){
      if (!next.includes(p)) next.push(p);
    }
    return next;
  });

  setShowBrowser(false);
}

  /* ---------------------------------------------------------
  OCR CONFIRMATION MODAL (Editable Fields)
--------------------------------------------------------- */
const applyOcrToForm = () => {
  if (!ocrParsed) return;

  setForm((prev) => {
    const updated = { ...prev };

    const applyField = (name: keyof typeof prev, ocrValue?: string) => {
      const el = document.querySelector<HTMLInputElement | HTMLTextAreaElement>(
        `[name="${name}"]`
      );

      const prevValue = prev[name] ?? "";
      const userTyped = el?.value ?? "";
      const trimmedUser = userTyped.trim();
      const trimmedPrev = String(prevValue).trim();
      const trimmedOcr = (ocrValue ?? "").trim();

      // Hierarchy:
      // 1. EditableField (userTyped different from prevValue and non-empty)
      // 2. OCR value (ocrValue)
      // 3. Previous form value (prevValue)
      if (trimmedUser !== "" && trimmedUser !== trimmedPrev) {
        // User edited this field in the modal → keep it
        updated[name] = userTyped;
      } else if (trimmedOcr !== "") {
        // No user edit → use OCR value
        updated[name] = ocrValue as string;
      } else {
        // No OCR value → keep previous form value
        updated[name] = prevValue;
      }
    };

    // Name & phone
    applyField("customer_name", ocrParsed.name);
    applyField("customer_phone", ocrParsed.phone);

    // Address fields — use correct field names
    applyField("customer_address_street", ocrParsed.address);
    applyField("customer_address_city", ocrParsed.city);
    applyField("customer_address_state", ocrParsed.state);
    applyField("customer_address_zip", ocrParsed.zip);

    return updated;
  });

  setShowOcrModal(false);
};

return (
  <>
    {/* ---------------------------------------------------------
        OCR MODAL
    --------------------------------------------------------- */}
    {showOcrModal && ocrParsed && (
  <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
    <div className="bg-[var(--card-bg)] p-[var(--section-gap)] rounded shadow-xl w-[500px] max-w-[95vw] max-h-[90vh] overflow-y-auto space-y-[var(--block-gap)] border border-[var(--border-color)]">
      <h2 className="text-lg font-semibold text-[var(--text-color)]">
        Confirm Extracted Information
      </h2>

      {ocrText && (
        <pre className="text-sm-d bg-[var(--input-bg)] p-2 rounded max-h-32 overflow-auto border border-[var(--border-color)] text-[var(--text-color)]">
          {ocrText}
        </pre>
      )}

      <div className="space-y-[var(--block-gap)] text-[length:var(--base-font-size)] text-[var(--text-color)]">
        <EditableField
          label="Name"
          ocrValue={ocrParsed.name}
          name="customer_name"
          form={form}
          setForm={setForm}
        />
        <EditableField
          label="Phone"
          ocrValue={ocrParsed.phone}
          name="customer_phone"
          form={form}
          setForm={setForm}
        />
        <EditableField
          label="Address"
          ocrValue={ocrParsed.address}
          name="customer_address_street"
          form={form}
          setForm={setForm}
        />
        <EditableField
          label="City"
          ocrValue={ocrParsed.city}
          name="customer_address_city"
          form={form}
          setForm={setForm}
        />
        <EditableField
          label="State"
          ocrValue={ocrParsed.state}
          name="customer_address_state"
          form={form}
          setForm={setForm}
        />
        <EditableField
          label="ZIP"
          ocrValue={ocrParsed.zip}
          name="customer_address_zip"
          form={form}
          setForm={setForm}
        />
      </div>

      <div className="flex justify-end gap-3 pt-[var(--section-gap)]">
        <button
          className="btn btn-primary"
          onClick={() => setShowOcrModal(false)}
        >
          Cancel
        </button>

        {/* OCR and manual searches share the same validated job-context request. */}
        <button
          type="button"
          className="btn btn-primary"
          disabled={paSearching}
          onClick={() => {
            if (!ocrParsed) return;
            setSnippetExtraFields({ phone: ocrParsed.phone ?? "", email: ocrParsed.email ?? "" });
            void runPropertyAppraiserSearch({
              address: form.customer_address_street || ocrParsed.address || "",
              city: form.customer_address_city || ocrParsed.city || "",
              state: form.customer_address_state || ocrParsed.state || "FL",
              zip: form.customer_address_zip || ocrParsed.zip || "",
            });
          }}
        >
          {paSearching ? "Searching..." : "Run PA Search"}
        </button>

        <button className="btn btn-primary" onClick={applyOcrToForm}>
          Apply to Form
        </button>
      </div>
    </div>
  </div>
)}

    {/* ---------------------------------------------------------
    PROPERTY APPRAISER SEARCH MODAL (OUTSIDE FORM)
--------------------------------------------------------- */}
 {showPaSearch && (
    <div className="pp-modal-backdrop" role="presentation">
      <div className="pp-modal-card" role="dialog" aria-modal="true" aria-label="Property Appraiser Search">
        <h2 className="text-xl font-bold">Property Appraiser Search</h2>
        <p className="mt-1 mb-5 text-sm opacity-70">Enter a complete Florida property address to run the county search.</p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {([
            { key: "address", label: "Street Address", placeholder: "123 Main Street", wide: true },
            { key: "city", label: "City", placeholder: "Orlando", wide: false },
            { key: "state", label: "State", placeholder: "FL", wide: false },
            { key: "zip", label: "ZIP Code", placeholder: "32801", wide: true },
          ] as const).map((field) => (
            <label key={field.key} className={`pp-field ${field.wide ? "sm:col-span-2" : ""}`}>
              <span>{field.label} <b className="text-red-500">*</b></span>
              <input
                id={`pa_${field.key}`}
                type="text"
                required
                value={paSearchPayload?.[field.key] ?? (field.key === "state" ? "FL" : "")}
                placeholder={field.placeholder}
                onChange={(event) => setPaSearchPayload((previous) => ({ ...previous, [field.key]: event.target.value }))}
                className="pp-input"
              />
            </label>
          ))}
        </div>
        <div className="pp-modal-actions">
          <button type="button" className="pp-btn-outline" disabled={paSearching} onClick={() => setShowPaSearch(false)}>Cancel</button>
          <button
            type="button"
            className="pp-btn-primary"
            disabled={paSearching}
            onClick={() => void runPropertyAppraiserSearch({
              address: paSearchPayload?.address,
              city: paSearchPayload?.city,
              state: paSearchPayload?.state ?? "FL",
              zip: paSearchPayload?.zip,
              county: paSearchPayload?.county,
            })}
          >
            <Search size={17} /> {paSearching ? "Searching..." : "Search Property Appraiser"}
          </button>
        </div>
      </div>
    </div>
  )}

    {/* ---------------------------------------------------------
        PROPERTY APPRAISER CONFIRMATION MODAL (OUTSIDE FORM)
    --------------------------------------------------------- */}
    {showPaConfirm && paResult && (
  <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
    <div className="bg-[var(--card-bg)] p-[var(--section-gap)] rounded shadow-xl w-[500px] max-w-[95vw] max-h-[90vh] overflow-y-auto space-y-[var(--block-gap)] border border-[var(--border-color)]">
      <h2 className="text-lg font-semibold text-[var(--text-color)]">
        Confirm Property Appraiser Data
      </h2>

      <p className="text-[length:var(--base-font-size)] text-[var(--text-color)] opacity-80">
        Review the extracted property appraiser information and apply it to the form.
      </p>

      <div className="space-y-[var(--block-gap)] text-[length:var(--base-font-size)] text-[var(--text-color)]">
        <EditableField
          label="Owner Name"
          ocrValue={paResult.ownerName}
          name="customer_name"
          form={form}
          setForm={setForm}
        />

        <EditableField
          label="Street Address"
          ocrValue={paResult.street}
          name="customer_address_street"
          form={form}
          setForm={setForm}
        />

        <EditableField
          label="City"
          ocrValue={paResult.city}
          name="customer_address_city"
          form={form}
          setForm={setForm}
        />

        <EditableField
          label="ZIP Code"
          ocrValue={paResult.zip}
          name="customer_address_zip"
          form={form}
          setForm={setForm}
        />

        <EditableField
          label="Legal Description"
          ocrValue={paResult.legalDescription}
          name="legal_description"
          form={form}
          setForm={setForm}
        />
      </div>

      <div className="text-sm">Year Built: {paResult.yearBuilt ?? "Not returned"}</div>
      {paResult.addressWarning && <p role="status" className="text-sm text-amber-700">{paResult.addressWarning}</p>}
      <div className="text-sm">Municipality: {paResult.municipality ?? "Not returned"}</div>
      {sketchWarning && <p role="status" className="text-sm text-amber-700">{sketchWarning}</p>}
      <div className="flex justify-end gap-3 pt-[var(--section-gap)]">
        <button
          className="btn btn-primary"
          onClick={() => setShowPaConfirm(false)}
        >
          Cancel
        </button>

        <button
          className="btn btn-primary"
          onClick={() => {
            // Apply parsed PA data to form
            applyPaToForm(paResult);

            // Overwrite with snippet-only fields when they exist
            setForm((prev) => ({
              ...prev,
              customer_phone: snippetExtraFields.phone || prev.customer_phone,
              customer_email: snippetExtraFields.email || prev.customer_email,
            }));

            setShowPaConfirm(false);
          }}
        >
          Populate Form
        </button>
      </div>
    </div>
  </div>
)}

    {/* ==========================================================
        JOB FORM: KEEP ORIGINAL OCR AND PDF FORM FIELD NAMES
       ========================================================== */}
    <div className="pp-job-columns">
      <form className="pp-job-main" data-no-global-autosave="true">
        <input type="hidden" name="template_paths" value={JSON.stringify(templates.map((t) => t.templatePath))} />
        <input type="hidden" name="company_document_paths" value={JSON.stringify(companyDocs)} />
        <input type="hidden" name="job_types" value={JSON.stringify(selectedJobTypes)} />
        {localJobId && <input type="hidden" name="job_id" value={localJobId} />}
        {initialJob?.companyId && <input type="hidden" name="company_id" value={initialJob.companyId} />}

        {/* Job details */}
        <section className="pp-job-card">
          <h2 className="pp-job-heading"><BriefcaseBusiness /><span>Job Details</span></h2>
          <div className="pp-job-four-col">
            <label className="pp-field">
              <span>Local Job #</span>
              <input className="pp-input pp-input-readonly" value={jobMeta.jobNumber ?? "Assigned automatically"} readOnly aria-label="Local job number" />
            </label>
            <label className="pp-field">
              <span>CRM / Prospect #</span>
              <input className="pp-input" name="crm_number" defaultValue={initialJob?.crmNumber ?? ""} placeholder="e.g., CRM-10458" />
            </label>
            <label className="pp-field">
              <span>Job Status</span>
              <select className="pp-input" name="job_status" defaultValue={initialJob?.status ?? "new"}>
                <option value="new">New Job</option>
                <option value="open">Open (Legacy)</option>
                <option value="prospect">Prospect</option>
                <option value="active">Active</option>
                <option value="in-progress">In Progress</option>
                <option value="pending">Pending</option>
                <option value="on-hold">On Hold</option>
                <option value="completed">Completed</option>
                <option value="closed">Closed</option>
              </select>
            </label>
            <div className="pp-field">
              <span id="pp-job-type-label">Job Types</span>
              <details className="pp-job-type-picker">
                <summary className="pp-input pp-job-type-trigger" aria-labelledby="pp-job-type-label">
                  <span className="pp-job-type-value">
                    {selectedJobTypes.length === 1
                      ? JOB_TRADES.find((trade) => trade.id === selectedJobTypes[0])?.label
                      : `${selectedJobTypes.length} job types selected`}
                  </span>
                  <span aria-hidden="true">▾</span>
                </summary>
                <div className="pp-job-type-menu" role="group" aria-label="Choose job types">
                  <p>Choose all work types included in this job.</p>
                  {JOB_TRADES.map((trade) => (
                    <label key={trade.id} className="pp-job-type-option">
                      <input
                        type="checkbox"
                        checked={selectedJobTypes.includes(trade.id)}
                        onChange={() => toggleJobType(trade.id)}
                      />
                      <span>{trade.label}</span>
                    </label>
                  ))}
                </div>
              </details>
            </div>
          </div>
          {/* Original quick-start workflows, relocated rather than removed. */}
          <div className="pp-quick-tools">
            <div className="pp-quick-upload" tabIndex={0}
              onFocus={() => setShowPasteHint(true)} onBlur={() => setShowPasteHint(false)}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                const file = event.dataTransfer.files?.[0];
                if (file) void handleSnippetUpload(file);
              }}
              onPaste={(event) => {
                if (document.activeElement !== event.currentTarget) return;
                const file = event.clipboardData.files?.[0] ??
                  Array.from(event.clipboardData.items).find((item) => item.type.startsWith("image/"))?.getAsFile();
                if (file) { event.preventDefault(); void handleSnippetUpload(file); }
              }}
            >
              <UploadCloud size={19} />
              <button type="button" onClick={() => fileInputRef.current?.click()}>
                {snippetUrl ? "Replace customer snippet" : "Upload or paste customer snippet"}
              </button>
              <input
                ref={fileInputRef} type="file" accept="image/png,image/jpeg" hidden
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void handleSnippetUpload(file);
                  event.currentTarget.value = "";
                }}
              />
              {showPasteHint && <small>Ctrl+V to paste image</small>}
            </div>
            <button type="button" className="pp-btn-outline pp-pa-launch" onClick={() => {
              setPaSearchPayload({
                address: form.customer_address_street,
                city: form.customer_address_city,
                state: form.customer_address_state || "FL",
                zip: form.customer_address_zip,
              });
              setShowPaSearch(true);
            }}>
              <Search size={17} /> Search Property Appraiser
            </button>
          </div>
          {snippetUrl && (
            <div className="pp-snippet-preview">
              <Image src={snippetUrl} alt="Uploaded customer snippet" width={360} height={180}
                className="rounded-lg border border-[var(--border-color)] object-contain"
                loader={({ src }) => src} unoptimized />
              <button type="button" className="pp-btn-outline" onClick={() => setSnippetUrl(null)}>Hide Preview</button>
            </div>
          )}
        </section>

        {/* Customer information */}
        <section className="pp-job-card">
          <h2 className="pp-job-heading"><UserRound /><span>Customer Information</span></h2>
          <div className="pp-form-grid-2">
            <label className="pp-field">
              <span>Customer Name <b>*</b></span>
              <input className="pp-input" name="customer_name" required value={form.customer_name}
                onChange={(event) => setForm((previous) => ({ ...previous, customer_name: event.target.value }))} />
            </label>
            <label className="pp-field">
              <span>Phone Number</span>
              <input className="pp-input" name="customer_phone" type="tel" placeholder="(954) 555-0184" value={form.customer_phone}
                onChange={(event) => setForm((previous) => ({ ...previous, customer_phone: event.target.value }))} />
            </label>
            <label className="pp-field pp-span-2">
              <span>Customer Email</span>
              <input className="pp-input" name="customer_email" type="email" placeholder="customer@email.com" value={form.customer_email}
                onChange={(event) => setForm((previous) => ({ ...previous, customer_email: event.target.value }))} />
            </label>
          </div>
        </section>

        {/* Property location */}
        <section className="pp-job-card">
          <h2 className="pp-job-heading"><MapPin /><span>Property Location</span></h2>
          <div className="pp-form-grid-2">
            <label className="pp-field">
              <span>Street Address <b>*</b></span>
              <input className="pp-input" name="customer_address_street" required value={form.customer_address_street}
                onChange={(event) => setForm((previous) => ({ ...previous, customer_address_street: event.target.value }))} />
            </label>
            <label className="pp-field">
              <span>City</span>
              <input className="pp-input" name="customer_address_city" value={form.customer_address_city}
                onChange={(event) => setForm((previous) => ({ ...previous, customer_address_city: event.target.value }))} />
            </label>
          </div>
          <div className="pp-form-grid-3 pp-section-gap">
            <label className="pp-field">
              <span>State</span>
              <select className="pp-input" name="customer_address_state" value={form.customer_address_state || "FL"}
                onChange={(event) => setForm((previous) => ({ ...previous, customer_address_state: event.target.value }))}>
                <option value="FL">FL</option>
              </select>
            </label>
            <label className="pp-field">
              <span>ZIP Code</span>
              <input className="pp-input" name="customer_address_zip" inputMode="numeric" value={form.customer_address_zip}
                onChange={(event) => setForm((previous) => ({ ...previous, customer_address_zip: event.target.value }))} />
            </label>
            <label className="pp-field">
              <span>Tax/Folio Number</span>
              <input className="pp-input" name="customer_tax_folio" value={form.customer_tax_folio}
                onChange={(event) => setForm((previous) => ({ ...previous, customer_tax_folio: event.target.value }))} />
            </label>
          </div>
          <label className="pp-field pp-section-gap">
            <span>Municipality</span>
            <input className="pp-input" name="municipality" value={form.municipality}
              onChange={(event) => setForm((previous) => ({ ...previous, municipality: event.target.value }))} />
          </label>
          <label className="pp-field pp-section-gap">
            <span>Year Built</span>
            <input className="pp-input" name="yearBuilt" type="number" min={1000} max={new Date().getFullYear() + 1} step={1} value={form.yearBuilt}
              onChange={(event) => setForm((previous) => ({ ...previous, yearBuilt: event.target.value }))} />
          </label>
          <label className="pp-field pp-section-gap">
            <span>Legal Description</span>
            <textarea className="pp-input pp-textarea" name="legal_description" rows={2} placeholder="Enter legal description (optional)"
              value={form.legal_description} onChange={(event) => setForm((previous) => ({ ...previous, legal_description: event.target.value }))} />
          </label>
        </section>

        {/* Project detail tabs: ALL fields stay mounted, so saving another tab never clears them. */}
        <section className="pp-job-card">
          <h2 className="pp-job-heading"><FileText /><span>Project Details</span></h2>
          <p className="pp-job-trade-help">Each selected trade has its own job value and scope of work. Switch tabs without losing your entries.</p>
          <div className="pp-job-trade-tabs" role="tablist" aria-label="Selected project types">
            {JOB_TRADES.map((tab) => {
              const selected = selectedJobTypes.includes(tab.id);
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  disabled={!selected}
                  aria-selected={activeTab === tab.id}
                  title={selected ? tab.label : `Select ${tab.label} in Job Types to enable`}
                  className={activeTab === tab.id ? "pp-trade-tab is-active" : "pp-trade-tab"}
                  onClick={() => setActiveTab(tab.id)}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
          {[
            { id: "windowdoor", price: "job_price_display", description: "desc_of_improvement", value: initialJob?.jobValue, desc: initialJob?.description },
            { id: "roofing", price: "roofing_job_price", description: "roofing_desc_of_improv", value: initialJob?.roofingJobValue, desc: initialJob?.roofingDescOfImprov },
            { id: "mechanical", price: "mech_job_price", description: "mech_desc_of_improv", value: initialJob?.mechanicalJobValue, desc: initialJob?.mechanicalDescOfImprov },
            { id: "electric", price: "elec_job_price", description: "elec_desc_of_improv", value: initialJob?.electricJobValue, desc: initialJob?.electricDescOfImprov },
          ].map((trade) => (
            // Keep all inputs mounted so fields for inactive tabs are still
            // submitted with Save & Preview, and switching tabs loses nothing.
            <div
              key={trade.id}
              className="pp-form-grid-2 pp-section-gap"
              hidden={activeTab !== trade.id}
            >
              <label className="pp-field">
                <span>Job Value</span>
                <input className="pp-input" name={trade.price} type="text" inputMode="decimal"
                  defaultValue={trade.value != null ? `$ ${trade.value.toLocaleString("en-US")}` : ""}
                  placeholder="$ 0.00"
                  onChange={(event) => { event.currentTarget.value = formatWithCommas(event.currentTarget.value); }}
                  onBlur={(event) => { event.currentTarget.value = finalizePrice(event.currentTarget.value); }} />
              </label>
              <label className="pp-field">
                <span>Description of Improvement</span>
                <textarea className="pp-input pp-textarea" name={trade.description} rows={2}
                  defaultValue={trade.desc ?? ""} placeholder="Describe the scope of work, materials, or improvements..." />
              </label>
            </div>
          ))}
        </section>

        {/* Preserve the working Save & Preview server action. Draft persistence is not wired yet. */}
        <div className="pp-job-save-bar">
          <button type="button" disabled className="pp-btn-outline" title="Draft-only saving will be available after the persistence flow is added">
            <Save size={17} /> Save Draft (Soon)
          </button>
          <button type="submit" formAction={onSave} className="pp-btn-primary"
            onClick={() => showToast("Saving job and generating previews...", { duration: 4000 })}>
            {mode === "create" ? "Save & Preview" : "Update & Preview"} <ArrowRight size={17} />
          </button>
        </div>
      </form>

      {/* Sidebar is sticky; each card grows with the number of selected documents. */}
      <aside className="pp-job-sidebar">
        <section className="pp-job-card pp-attachments-card">
          <div className="pp-sidebar-heading">
            <h2 className="pp-job-heading"><Paperclip /><span>Attachments</span></h2>
            <button type="button" className="pp-btn-primary" onClick={() => setShowBrowser(true)}><Plus size={17} /> Add Document</button>
          </div>
          <div className="pp-document-counts">
            <span>All Documents ({templates.length + companyDocs.length})</span>
            <span>Templates ({templates.length})</span>
            <span>Uploads ({companyDocs.length})</span>
          </div>
          {templates.length === 0 && companyDocs.length === 0 && (
            <div className="pp-empty-documents">
              <FolderOpen size={56} strokeWidth={1.35} />
              <h3>No documents added yet</h3>
              <p>Use Add Document to select templates or company files.</p>
            </div>
          )}
          {(templates.length > 0 || companyDocs.length > 0) && (
            <ul className="pp-document-list">
              {templates.map((template) => (
                <li key={template.id} className="pp-document-row">
                  <FileText size={19} /><span title={template.templateName}>{template.templateName}</span>
                  <button type="button" aria-label={`Remove ${template.templateName}`} onClick={() => void handleRemove(template.id)}>Remove</button>
                </li>
              ))}
              {companyDocs.map((path) => (
                <li key={path} className="pp-document-row">
                  <FileText size={19} /><span title={path}>{path.split("/").pop()}</span>
                  <button type="button" aria-label={`Remove ${path}`} onClick={() => setCompanyDocs((previous) => previous.filter((item) => item !== path))}>Remove</button>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="pp-job-card">
          <div className="pp-sidebar-heading">
            <h2 className="pp-job-heading"><PenTool /><span>Building Sketch</span></h2>
            <button type="button" className="pp-btn-outline" disabled title="Per-job drawing integration is coming soon">Open Drawing Tool</button>
          </div>
          <div className="pp-sketch-grid">
            {sketchUrl ? <a href={sketchUrl} target="_blank" rel="noreferrer" style={{display:"flex", width:"100%", height:"100%", justifyContent:"center"}}>
              <Image src={sketchUrl} alt="Property appraiser building sketch" width={500} height={500} unoptimized
                style={{width:"100%", height:"100%", objectFit:"contain"}} onError={() => setSketchWarning("Sketch could not be displayed. Reopen the job or search again.")} />
            </a> : <svg viewBox="0 0 320 200" role="img" aria-label="Placeholder house outline" className="pp-sketch-outline">
              <g fill="none" stroke="#1167f5" strokeWidth="2" strokeLinejoin="round">
                <path d="M52 99 L160 32 L268 99"/><path d="M73 100 V176 H247 V100"/><path d="M105 176 V109 H217 V176"/>
                <path d="M146 176 V131 H185 V176"/><path d="M105 88 L160 57 L215 88"/><path d="M247 79 V49 H264 V89"/>
              </g>
            </svg>}
          </div>
          <div className="pp-sketch-description">
            <h3>{sketchUrl ? "Property appraiser sketch" : "No sketch created yet"}</h3>
            <p>{sketchWarning || (sketchUrl ? "Original image. Click to open full size." : "Search the property appraiser to retrieve a building sketch.")}</p>
          </div>
          <div className="pp-sketch-actions">
            <button type="button" className="pp-btn-outline" disabled title="Sketch upload is coming soon"><UploadCloud size={17} /> Upload Sketch</button>
            <button type="button" className="pp-btn-outline" disabled title="Per-job sketch creation is coming soon"><Plus size={17} /> Create New Sketch</button>
          </div>
        </section>
      </aside>
    </div>

    {/* Preserve the existing folder selection workflow and bucket classification. */}
    {showBrowser && (
      <FolderBrowserPanel
        mode="job"
        initialPath={`companies/${companyCode}/documents`}
        companyCode={companyCode}
        onClose={() => setShowBrowser(false)}
        onSelectFile={(paths) => {
          const companyPaths = paths.filter((path) => path.startsWith("companies/"));
          const templatePaths = paths.filter((path) => path.startsWith("templates/"));
          if (templatePaths.length) void handleSelectTemplate(templatePaths);
          if (companyPaths.length) void handleSelectCompanyDocs(companyPaths);
        }}
      />
    )}
  </>
);
}

