import ExcelJS from "exceljs";
import { loadWorkbook } from "./excel";
import { patchWorkbookCells } from "./xlsxPackage";
import type { PreviewCell, WorkbookEdit, WorkbookPreview, WorkbookValue } from "./workbookPreviewTypes";

const MAX_ROWS = 120;
const MAX_COLUMNS = 60;
const MAX_EDITS = 1000;
type Rect = { top: number; left: number; bottom: number; right: number };
function coordinates(address: string) {
  const match = /^([A-Z]{1,3})([1-9][0-9]{0,6})$/.exec(address.replace(/\$/g, ""));
  if (!match) return null;
  const col = [...match[1]].reduce((n,c) => n * 26 + c.charCodeAt(0) - 64, 0);
  const row = Number(match[2]);
  return col <= 16384 && row <= 1048576 ? {row, col} : null;
}
function rectangle(range: string): Rect | null {
  const [a, b = a] = range.split(":");
  const first = coordinates(a), last = coordinates(b);
  return first && last ? {top: first.row, left: first.col, bottom: last.row, right: last.col} : null;
}
function contains(rect: Rect, row: number, col: number) {
  return row >= rect.top && row <= rect.bottom && col >= rect.left && col <= rect.right;
}
function limits(sheet: ExcelJS.Worksheet) {
  return {rows: Math.min(MAX_ROWS, Math.max(15, sheet.rowCount)), cols: Math.min(MAX_COLUMNS, Math.max(12, sheet.columnCount))};
}
function isVisible(sheet: ExcelJS.Worksheet) { return sheet.state === "visible" || !sheet.state; }
function formulaRanges(sheet: ExcelJS.Worksheet) {
  const ranges: Rect[] = [];
  sheet.eachRow(row => row.eachCell(cell => {
    const value = cell.value;
    if (cell.type === ExcelJS.ValueType.Formula && value && typeof value === "object" && "ref" in value && typeof value.ref === "string") {
      const rect = rectangle(value.ref);
      if (rect) ranges.push(rect);
    }
  }));
  return ranges;
}
function editable(sheet: ExcelJS.Worksheet, cell: ExcelJS.Cell, ranges: Rect[]) {
  if (!isVisible(sheet) || cell.type === ExcelJS.ValueType.Formula) return false;
  const point = coordinates(cell.address);
  if (!point || ranges.some(range => contains(range, point.row, point.col))) return false;
  if ((sheet as unknown as {sheetProtection?: {sheet?: boolean}}).sheetProtection?.sheet && cell.protection?.locked !== false) return false;
  // Do not replace dates, rich text, links, errors or other structured values.
  return cell.value == null || typeof cell.value === "string" || typeof cell.value === "number" || typeof cell.value === "boolean";
}
function scalar(cell: ExcelJS.Cell): WorkbookValue {
  const value = cell.value;
  return typeof value === "string" || typeof value === "number" || typeof value === "boolean" ? value : null;
}
function rgb(value: string | undefined) {
  return value && /^[0-9A-F]{8}$/i.test(value) ? `#${value.slice(2)}` : undefined;
}
export async function readWorkbookPreview(bytes: Buffer, name: string, fingerprint: string, worksheet?: string): Promise<WorkbookPreview> {
  const book = await loadWorkbook(bytes);
  const sheets = book.worksheets.filter(isVisible);
  const sheet = worksheet ? sheets.find(s => s.name === worksheet) : sheets[0];
  if (!sheet) throw new Error("Visible worksheet not found.");
  const {rows, cols} = limits(sheet);
  const truncated = sheet.rowCount > rows || sheet.columnCount > cols;
  const ranges = formulaRanges(sheet);
  const merges = (sheet.model.merges ?? []).map(rectangle).filter((r): r is Rect => r !== null);
  const grid = Array.from({length: rows}, (_, r) => Array.from({length: cols}, (_, c): PreviewCell => {
    const cell = sheet.getCell(r+1, c+1);
    const master = cell.isMerged ? cell.master : cell;
    const covered = master.address !== cell.address;
    const merged = !covered ? merges.find(m => m.top === r+1 && m.left === c+1) : undefined;
    const font = master.font;
    const fill = master.fill;
    const alignment = master.alignment?.horizontal;
    return {
      address: master.address, covered, text: covered ? "" : master.text.slice(0, 2000), value: covered ? null : scalar(master),
      editable: !covered && editable(sheet, master, ranges),
      rowSpan: merged ? Math.min(rows, merged.bottom)-r : 1,
      colSpan: merged ? Math.min(cols, merged.right)-c : 1,
      bold: Boolean(font?.bold), italic: Boolean(font?.italic), color: rgb(font?.color?.argb),
      fill: fill?.type === "pattern" && fill.pattern === "solid" ? rgb(fill.fgColor?.argb) : undefined,
      align: alignment === "left" || alignment === "center" || alignment === "right" ? alignment : undefined,
      fontSize: font?.size ? Math.max(8, Math.min(24, font.size * 4 / 3)) : undefined,
    };
  }));
  return {name, fingerprint, sheets: sheets.map(s=>s.name), worksheet: sheet.name, rows: grid,
    widths: Array.from({length: cols}, (_, c) => Math.max(24, Math.min(240, (sheet.getColumn(c+1).width ?? 9) * 7 + 5))),
    heights: Array.from({length: rows}, (_, r) => Math.max(23, Math.min(160, (sheet.getRow(r+1).height ?? 15) * 4 / 3))),
    truncated};
}
export async function editGeneratedWorkbook(bytes: Buffer, input: unknown) {
  if (!Array.isArray(input) || input.length > MAX_EDITS) throw new Error("Invalid edits (maximum 1,000 cells).");
  if (!input.length) return bytes;
  const book = await loadWorkbook(bytes);
  const edits: WorkbookEdit[] = [];
  const seen = new Set<string>();
  const rangesBySheet = new Map<string, Rect[]>();
  // Capture limits before getCell can expand the in-memory worksheet.
  const bounds = new Map(book.worksheets.map(sheet => [sheet.name, limits(sheet)]));
  for (const raw of input) {
    if (!raw || typeof raw.worksheet !== "string" || typeof raw.cell !== "string" || !/^[A-Z]{1,3}[1-9][0-9]{0,6}$/.test(raw.cell)) throw new Error("Invalid edit target.");
    const sheet = book.worksheets.find(s => s.name === raw.worksheet);
    const point = coordinates(raw.cell), bound = bounds.get(raw.worksheet);
    if (!sheet || !isVisible(sheet) || !point || !bound || point.row > bound.rows || point.col > bound.cols) throw new Error("Cell is outside the editable preview.");
    if (!rangesBySheet.has(sheet.name)) rangesBySheet.set(sheet.name, formulaRanges(sheet));
    const target = sheet.getCell(raw.cell), cell = target.isMerged ? target.master : target;
    if (cell.address !== raw.cell || !editable(sheet, cell, rangesBySheet.get(sheet.name)!)) throw new Error(`Cell ${sheet.name}!${raw.cell} is read-only or is not the merged range anchor.`);
    const value: unknown = raw.value;
    if (value !== null && typeof value !== "boolean" && !(typeof value === "number" && Number.isFinite(value)) && !(typeof value === "string" && value.length <= 32767 && !/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(value))) throw new Error("Invalid cell value.");
    const key = JSON.stringify([sheet.name, cell.address]);
    if (seen.has(key)) throw new Error("Duplicate cell edit.");
    seen.add(key);
    edits.push({worksheet: sheet.name, cell: cell.address, value: value as WorkbookValue});
  }
  return patchWorkbookCells(bytes, edits);
}
