import type { FormTemplate, Prisma } from "@prisma/client";
import { canonicalKeys } from "./canonicalData";
import { templateWhere, type TemplateBucket } from "./templateStorage";

// Legacy compatibility is restricted to registered PDFs with evidence of mapping/use.
// No storage object alone is eligible. New versions require explicit approval.
const keys = new Set(canonicalKeys);
export function legacyCanonicalFields(fields: Prisma.JsonValue) {
  return Array.isArray(fields) && fields.some(field => typeof field === "string" && (
    keys.has(field.toLowerCase().trim()) || keys.has(field.toLowerCase().trim().replace(/#\d+$/, "")) || keys.has(field.toLowerCase().trim().replace(/\d+$/, ""))
  ));
}
export type EligibleTemplate = FormTemplate & {
  mappings?: {
    pdfFieldName: string;
    mappedTo: string;
  }[];
  jobDocuments?: {
    id: string;
  }[];
};
export function companyTemplateAllowed(template: EligibleTemplate | undefined, company: {id: string; companyCode: string}, path: string, retained = false) {
  if (!template || !path.startsWith(`${company.companyCode}/documents/`)) return false;
  if (![template.path, template.storagePath].some(value => value === path || value === `companies/${path}`)) return false;
  if (template.companyOwnerId || template.approvalStatus) {
    return template.companyOwnerId === company.id && template.companyCode === company.companyCode &&
      (template.approvalStatus === "APPROVED" || (retained && template.approvalStatus === "ARCHIVED"));
  }
  if (template.documentFormat !== "PDF" || !path.toLowerCase().endsWith(".pdf")) return false;
  if (template.companyCode !== null && template.companyCode !== company.companyCode) return false;
  return Boolean(template.mappings?.some(row => row.mappedTo.trim()) || template.jobDocuments?.length || legacyCanonicalFields(template.fieldNames));
}
export function eligibilityInclude(companyId: string) {
  return { mappings: true as const, jobDocuments: { where: { job: { companyId } }, select: { id: true as const }, take: 1 } };
}
export function selectEligible(records: EligibleTemplate[], bucket: TemplateBucket, path: string, company: {id: string; companyCode: string}, previousId?: string | null) {
  const template = records.find(row => row.id === previousId) ?? (records.length === 1 ? records[0] : undefined);
  if (bucket === "companies" && !companyTemplateAllowed(template, company, path, Boolean(previousId && template?.id === previousId))) throw new Error("Company document is not approved or is outside this company.");
  if (bucket === "templates" && !path.toLowerCase().endsWith(".pdf")) throw new Error("Public templates must be PDFs.");
  return template;
}
export { templateWhere };
