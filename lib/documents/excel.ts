import ExcelJS from "exceljs";
import JSZip from "jszip";
import { patchWorkbook } from "./xlsxPackage";
import { canonicalKeys, type DocumentValue } from "./canonicalData";

export type CellMapping = { targetType: "cell"; worksheet: string; cell: string; canonicalKey: string };
export type PdfMapping = { targetType: "pdfField"; field: string; canonicalKey: string };
export type DocumentMapping = CellMapping | PdfMapping;
const keys = new Set(canonicalKeys);
const MAX_EXPANDED = 48 * 1024 * 1024;
export const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
export const MAX_DOCUMENT_SIZE = 4 * 1024 * 1024;

// Check the ZIP central directory before inflation, including declared sizes.
function checkZip(bytes: Buffer) {
  if (bytes.length > MAX_DOCUMENT_SIZE || bytes.length < 22) throw new Error("Workbook exceeds the 4 MB limit or is invalid.");
  let end = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (bytes.readUInt32LE(i) === 0x06054b50 && i + 22 + bytes.readUInt16LE(i + 20) === bytes.length) { end = i; break; }
  }
  if (end < 0 || bytes.readUInt16LE(end+4) || bytes.readUInt16LE(end+6)) throw new Error("Unsupported ZIP workbook.");
  const count = bytes.readUInt16LE(end+10);
  let pos = bytes.readUInt32LE(end+16), total = 0;
  if (count > 2000 || count !== bytes.readUInt16LE(end+8) || pos + bytes.readUInt32LE(end+12) !== end) throw new Error("Unsupported workbook archive.");
  for (let i = 0; i < count; i++) {
    if (pos + 46 > end || bytes.readUInt32LE(pos) !== 0x02014b50) throw new Error("Malformed workbook archive.");
    const size = bytes.readUInt32LE(pos+24), length = bytes.readUInt16LE(pos+28);
    const next = pos + 46 + length + bytes.readUInt16LE(pos+30) + bytes.readUInt16LE(pos+32);
    if (next > end || bytes.readUInt16LE(pos+8) & 1) throw new Error("Encrypted or malformed workbook.");
    total += size;
    const name = bytes.toString("utf8", pos+46, pos+46+length);
    if (total > MAX_EXPANDED || /(?:^|\/)(?:\.\.|vbaProject[^/]*|activeX|embeddings|externalLinks|connections\.xml)(?:\/|$)/i.test(name)) throw new Error("Workbook contains oversized, executable, embedded or external-link content.");
    pos = next;
  }
  if (pos !== end) throw new Error("Malformed workbook directory.");
}
export async function loadWorkbook(bytes: Buffer) {
  checkZip(bytes);
  const zip = await JSZip.loadAsync(bytes, { checkCRC32: true });
  const types = await zip.file("[Content_Types].xml")?.async("string");
  if (!types || !zip.file("xl/workbook.xml") || /macroEnabled|vbaProject|oleObject|activeX/i.test(types)) throw new Error("Only ordinary XLSX workbooks are supported.");
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(bytes as unknown as Parameters<typeof book.xlsx.load>[0]);
  if (!book.worksheets.length || book.worksheets.length > 50) throw new Error("Unsupported worksheet count.");
  return book;
}
function resolveCell(book: ExcelJS.Workbook, mapping: CellMapping) {
  const sheet = book.getWorksheet(mapping.worksheet);
  if (!sheet || !/^[A-Z]{1,3}[1-9][0-9]{0,6}$/.test(mapping.cell)) throw new Error("Invalid worksheet or cell address.");
  const rowNumber = Number(mapping.cell.replace(/^[A-Z]+/, ""));
  const columnNumber = [...mapping.cell.replace(/\d/g, "")].reduce((n,c)=>n*26+c.charCodeAt(0)-64,0);
  if (rowNumber > 1048576 || columnNumber > 16384) throw new Error("Cell is outside Excel limits.");
  const target = sheet.getCell(mapping.cell);
  const cell = target.isMerged ? target.master : target;
  if (cell.type === ExcelJS.ValueType.Formula) throw new Error(`Formula cell ${sheet.name}!${cell.address} cannot be mapped.`);
  if ((sheet as unknown as {sheetProtection?: {sheet?: boolean}}).sheetProtection?.sheet && cell.protection?.locked !== false) throw new Error(`Protected cell ${sheet.name}!${cell.address} cannot be mapped.`);
  return cell;
}
export async function validateMappings(bytes: Buffer, input: unknown) {
  if (!Array.isArray(input) || input.length > 1000) throw new Error("Invalid mapping list.");
  const book = await loadWorkbook(bytes);
  const seen = new Set<string>();
  return input.map((row): CellMapping => {
    if (!row || row.targetType !== "cell" || typeof row.worksheet !== "string" || typeof row.cell !== "string" || !keys.has(row.canonicalKey)) throw new Error("Unsupported cell mapping.");
    const cell = resolveCell(book, row);
    const key = JSON.stringify([row.worksheet, cell.address]);
    if (seen.has(key)) throw new Error(`Duplicate cell mapping: ${row.worksheet}!${cell.address}`);
    seen.add(key);
    return {targetType: "cell", worksheet: row.worksheet, cell: cell.address, canonicalKey: row.canonicalKey};
  });
}
export async function inspectWorkbook(bytes: Buffer) {
  const book = await loadWorkbook(bytes);
  return book.worksheets.map(sheet => {
    const rowCount = Math.min(Math.max(sheet.rowCount, 15), 120);
    const columnCount = Math.min(Math.max(sheet.columnCount, 12), 60);
    const cells = Array.from({length: rowCount}, (_, r) => Array.from({length: columnCount}, (_, c) => {
      const cell = sheet.getCell(r+1, c+1);
      const master = cell.isMerged ? cell.master : cell;
      return { address: cell.address, target: master.address, text: cell === master ? cell.text.slice(0, 500) : "", formula: master.type === ExcelJS.ValueType.Formula };
    }));
    return {name: sheet.name, state: sheet.state, rowCount, columnCount, mergedRanges: sheet.model.merges ?? [], truncated: sheet.rowCount > rowCount || sheet.columnCount > columnCount, cells};
  });
}
// Reject likely destructive round trips: ExcelJS is not a full Excel fidelity engine.
export async function verifyRoundTrip(original: Buffer, generated: Buffer) {
  const [a, b] = await Promise.all([JSZip.loadAsync(original), JSZip.loadAsync(generated)]);
  const sensitive = /^(xl\/(?:media|drawings|charts|pivotTables|pivotCache|tables|printerSettings|ctrlProps|slicers)\/|customXml\/)/i;
  const before = Object.keys(a.files).filter(name => !a.files[name].dir && sensitive.test(name));
  const after = Object.keys(b.files).filter(name => !b.files[name].dir && sensitive.test(name));
  // File names may change; match feature counts by category and binary payloads for media/print settings.
  const category = (name: string) => name.split("/").slice(0, name.startsWith("xl/") ? 2 : 1).join("/");
  for (const group of new Set(before.map(category))) {
    if (after.filter(n => category(n) === group).length < before.filter(n => category(n) === group).length) throw new Error(`ExcelJS did not preserve ${group}. This workbook needs a different generation approach.`);
  }
  for (const name of before.filter(n => /^xl\/(media|printerSettings)\//i.test(n))) {
    const contents = await a.files[name].async("nodebuffer");
    let found = false;
    for (const candidate of after.filter(n => category(n) === category(name))) {
      if (contents.equals(await b.files[candidate].async("nodebuffer"))) { found = true; break; }
    }
    if (!found) throw new Error(`ExcelJS changed embedded media or printer settings: ${name}`);
  }
  const [oldBook, newBook] = await Promise.all([loadWorkbook(original), loadWorkbook(generated)]);
  if (oldBook.worksheets.length !== newBook.worksheets.length) throw new Error("Worksheet count changed.");
  for (const sheet of oldBook.worksheets) {
    const result = newBook.getWorksheet(sheet.name);
    if (!result || result.state !== sheet.state || result.pageSetup.printArea !== sheet.pageSetup.printArea || result.getImages().length !== sheet.getImages().length) throw new Error(`Worksheet, print area or images changed: ${sheet.name}`);
    if (JSON.stringify([...(sheet.model.merges ?? [])].sort()) !== JSON.stringify([...(result.model.merges ?? [])].sort())) throw new Error(`Merged ranges changed: ${sheet.name}`);
    sheet.eachRow(row => row.eachCell(cell => {
      if (cell.type === ExcelJS.ValueType.Formula && result.getCell(cell.address).formula !== cell.formula) throw new Error(`Formula changed: ${sheet.name}!${cell.address}`);
    }));
  }
}
export async function generateExcel(source: Buffer, mappings: unknown, values: Record<string, DocumentValue>) {
  const validated = await validateMappings(source, mappings);
  if (!validated.length) throw new Error("Map at least one workbook cell.");
  return patchWorkbook(source, validated, values);
}
