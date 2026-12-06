import { fillPdf } from "@/lib/pdf/fillPdf";
import { readPdfFields } from "./templateStorage";
import { autoMapFields } from "@/lib/mapping/autoMapping";
import { generateExcel, type PdfMapping } from "./excel";
import type { DocumentValue } from "./canonicalData";
import type { FormattingPreferences } from "@/lib/utils/formatters";
export const DEFAULT_FORMATTING: FormattingPreferences = { addressFormat: "usps", addressCase: "title", nameFormat: "first-last", nameCase: "title", phoneFormat: "parentheses", documentFont: "inter" };
export async function generateDocument(input: {format: string; source: Buffer; mappings: unknown; values: Record<string, DocumentValue>; pdfData?: {company: Record<string, unknown>; job: Record<string, unknown>; formattingPrefs: FormattingPreferences}}): Promise<Uint8Array> {
  if (input.format === "XLSX") return generateExcel(input.source, input.mappings, input.values);
  if (input.format !== "PDF") throw new Error("Unsupported document format.");
  const pdf = input.pdfData ?? {company: input.values, job: input.values, formattingPrefs: DEFAULT_FORMATTING};
  const fieldMappings = Object.fromEntries((input.mappings as PdfMapping[]).map(row => [row.field, row.canonicalKey]));
  return fillPdf({templateBuffer: input.source, autoMapped: autoMapFields(await readPdfFields(input.source)), fieldMappings, ...pdf});
}
