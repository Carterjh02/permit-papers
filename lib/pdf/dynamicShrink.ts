import { PDFDocument, PDFField, PDFTextField, PDFFont, PDFName, PDFString } from "pdf-lib";

// Presentation policy only. Value selection and font-family preferences remain in fillPdf.
const PREFERRED_FONT_SIZE = 10;
const PREFERRED_MIN_FONT_SIZE = 8;
const SMALL_FONT_WARNING = 6;
const ABSOLUTE_MIN_FONT_SIZE = 4;
const FONT_STEP = 0.5;
// Prefer wrapping over an unusually small single line, if it genuinely fits.
const AUTO_WRAP_THRESHOLD = PREFERRED_MIN_FONT_SIZE;
// Extra clearance beyond pdf-lib's own border/padding allowance.
const SAFETY_MARGIN = 0.5;

export type FieldKind = "numeric" | "multi" | "single";
export interface FieldMeta {
  name: string;
  normalizedName: string;
  width: number;
  height: number;
  multiline: boolean;
  kind: FieldKind;
}
export type ShrinkMode = "words" | "chars";
export interface ShrinkRule {
  mode: ShrinkMode;
  minFont: number;
  maxFont: number;
  sharedLayout: boolean;
}
export interface TextLayout {
  fontSize: number;
  lines: string[];
}

function normalize(name: string): string {
  return name.replace(/\s+/g, "").trim().toLowerCase();
}

function analyzeTextField(field: PDFTextField): FieldMeta | null {
  const widgets = field.acroField.getWidgets();
  if (!widgets.length) return null;
  let width = Infinity;
  let height = Infinity;
  for (const widget of widgets) {
    const rect = widget.getRectangle();
    const rotation = ((widget.getAppearanceCharacteristics()?.getRotation() ?? 0) % 360 + 360) % 360;
    const rotated = rotation === 90 || rotation === 270;
    const border = Math.max(0, widget.getBorderStyle()?.getWidth() ?? 0);
    // Match the normal appearance provider's border and padding, with a small safety margin.
    const inset = border + (field.isCombed() ? 0 : 1) + SAFETY_MARGIN;
    const w = (rotated ? rect.height : rect.width) - 2 * inset;
    const h = (rotated ? rect.width : rect.height) - 2 * inset;
    width = Math.min(width, w);
    height = Math.min(height, h);
  }
  const name = field.getName();
  const normalizedName = normalize(name);
  const multiline = field.isMultiline();
  return {
    name, normalizedName, width, height, multiline,
    kind: multiline ? "multi" : /(?:folio|tax|number|license|phone|zip|price)/.test(normalizedName) ? "numeric" : "single",
  };
}

export function analyzeFields(fields: PDFField[]): Record<string, FieldMeta> {
  const result: Record<string, FieldMeta> = Object.create(null);
  for (const field of fields) {
    if (!(field instanceof PDFTextField)) continue;
    const meta = analyzeTextField(field);
    if (!meta) continue;
    const previous = result[meta.name];
    result[meta.name] = previous ? {
      ...meta,
      width: Math.min(previous.width, meta.width),
      height: Math.min(previous.height, meta.height),
      multiline: previous.multiline && meta.multiline,
    } : meta;
  }
  return result;
}

export function getShrinkRule(meta: FieldMeta): ShrinkRule {
  return {
    mode: meta.multiline ? "words" : "chars",
    minFont: ABSOLUTE_MIN_FONT_SIZE,
    maxFont: PREFERRED_FONT_SIZE,
    sharedLayout: true,
  };
}

// Measure words without inserting line breaks into the stored PDF value.
// Long unbroken identifiers are never split or truncated by this helper.
function measureLines(text: string, size: number, width: number, font: PDFFont, multiline: boolean): string[] | null {
  const measure = (value: string) => font.widthOfTextAtSize(value, size);
  if (!multiline) {
    const line = text.replace(/\r\n|\r|\n/g, " ");
    return measure(line) <= width ? [line] : null;
  }
  const lines: string[] = [];
  for (const paragraph of text.split(/\r\n|\r|\n/)) {
    if (measure(paragraph) <= width) {
      lines.push(paragraph);
      continue;
    }
    // Keep whitespace in the measured lines rather than silently changing data.
    const words = paragraph.match(/\S+\s*|\s+/g) ?? [];
    let line = "";
    for (const word of words) {
      if (measure(line + word) <= width) {
        line += word;
        continue;
      }
      if (line) lines.push(line);
      if (measure(word) > width) return null;
      line = word;
    }
    lines.push(line);
  }
  return lines;
}

class TextDoesNotFitError extends Error {}

export function computeLayoutWithRule(
  text: string,
  fieldWidth: number,
  fieldHeight: number,
  baseFont: PDFFont,
  rule: ShrinkRule,
  multiline = false,
  combCells?: number,
): TextLayout {
  if (!Number.isFinite(fieldWidth) || !Number.isFinite(fieldHeight) || fieldWidth <= 0 || fieldHeight <= 0) {
    throw new Error("PDF text field has no usable space for its value.");
  }
  if (combCells !== undefined && (!Number.isInteger(combCells) || combCells <= 0 || text.length > combCells)) {
    throw new Error("PDF comb field has insufficient character cells.");
  }
  const upper = Math.min(PREFERRED_FONT_SIZE, rule.maxFont);
  const lower = Math.max(ABSOLUTE_MIN_FONT_SIZE, rule.minFont);
  // Start at the same size for every field, never grow to fill unused space.
  for (let size = upper; size >= lower; size -= FONT_STEP) {
    const glyphHeight = baseFont.heightAtSize(size, { descender: true });
    if (glyphHeight > fieldHeight) continue;
    if (combCells !== undefined) {
      const cellWidth = fieldWidth / combCells;
      if ([...text].every(ch => baseFont.widthOfTextAtSize(ch, size) <= cellWidth)) {
        return { fontSize: size, lines: [text] };
      }
      continue;
    }
    const lines = measureLines(text, size, fieldWidth, baseFont, multiline);
    if (!lines) continue;
    const requiredHeight = multiline ? glyphHeight * 1.2 * lines.length : glyphHeight;
    if (requiredHeight <= fieldHeight) return { fontSize: size, lines };
  }
  // Do not produce a deceptively complete permit with invisible/clipped required data.
  throw new TextDoesNotFitError(`PDF text does not fit within the field at ${lower} pt. Enlarge the template field or review its value.`);
}

// Set both levels explicitly: pdf-lib's appearance provider may prefer widget DA
// over field DA. An existing nonempty DA is not necessarily a valid font definition.
function applyAppearance(field: PDFTextField, font: PDFFont, size: number) {
  const appearance = `${PDFName.of(font.name).toString()} ${size} Tf 0 g`;
  field.acroField.setDefaultAppearance(appearance);
  for (const widget of field.acroField.getWidgets()) {
    widget.dict.set(PDFName.of("DA"), PDFString.of(appearance));
  }
}

export async function applyDynamicShrink(
  field: PDFTextField,
  text: string,
  pdfDoc: PDFDocument,
  baseFont: PDFFont,
  meta: FieldMeta,
): Promise<void> {
  // Retain the existing public API; the font is already embedded in this document.
  void pdfDoc;
  if (!field.acroField.getWidgets().length) {
    field.setText(text);
    return;
  }
  try {
    const combCells = field.isCombed() ? field.getMaxLength() : undefined;
    const rule = getShrinkRule(meta);
    const originallyMultiline = field.isMultiline();
    const mayAutoWrap = !originallyMultiline && !field.isCombed() &&
      !field.isPassword() && !field.isFileSelector() && meta.kind !== "numeric";
    let layout: TextLayout | undefined;
    let singleLineOverflow: TextDoesNotFitError | undefined;
    try {
      layout = computeLayoutWithRule(text, meta.width, meta.height, baseFont, rule, originallyMultiline, combCells);
    } catch (error) {
      if (!mayAutoWrap || !(error instanceof TextDoesNotFitError)) throw error;
      singleLineOverflow = error;
    }

    // Only enable multiline on the generated copy, never on the source template.
    // Both dimensions must fit; prefer at least one half-point improvement.
    if (mayAutoWrap && (!layout || layout.fontSize < AUTO_WRAP_THRESHOLD)) {
      try {
        const wrapped = computeLayoutWithRule(text, meta.width, meta.height, baseFont, rule, true);
        if (wrapped.lines.length >= 2 && (!layout || wrapped.fontSize >= layout.fontSize + FONT_STEP)) {
          field.enableMultiline();
          layout = wrapped;
          console.info("[PDF sizing] Enabled multiline fallback", { field: field.getName(), fontSize: wrapped.fontSize });
        }
      } catch (error) {
        if (!(error instanceof TextDoesNotFitError)) throw error;
        // Keep the fitting single line if there is insufficient room for wrapping.
      }
    }
    if (!layout) throw singleLineOverflow ?? new Error("No fitting PDF text layout.");
    if (layout.fontSize < SMALL_FONT_WARNING) {
      console.warn("[PDF sizing] Emergency small font; review template geometry", { field: field.getName(), fontSize: layout.fontSize, preferredMinimum: PREFERRED_MIN_FONT_SIZE });
    }
    // Keep the original complete value; pdf-lib handles the visual wrapping.
    field.setText(text);
    // Repair malformed/missing DA and replace inherited/widget font-size overrides.
    // No setFontSize call: it requires a pre-existing valid Tf operator.
    applyAppearance(field, baseFont, layout.fontSize);
    // One update for the entire field, so all its widgets use the same chosen size.
    field.updateAppearances(baseFont);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`PDF field ${field.getName()}: ${message}`, { cause: error });
  }
}

export function createShrinker(
  pdfDoc: PDFDocument,
  baseFont: PDFFont,
  fieldMetaMap: Record<string, FieldMeta>,
) {
  return async (field: PDFTextField, value: string) => {
    const meta = fieldMetaMap[field.getName()] ?? analyzeTextField(field);
    if (!meta) {
      field.setText(value);
      return;
    }
    await applyDynamicShrink(field, value, pdfDoc, baseFont, meta);
  };
}
