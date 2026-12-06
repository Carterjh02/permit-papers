import JSZip from "jszip";
import { DOMParser, XMLSerializer, type Element } from "@xmldom/xmldom";
import { posix } from "node:path";
import type { CellMapping } from "./excel";
import type { DocumentValue } from "./canonicalData";

const SS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
function parseXml(text: string) {
  if (/<!DOCTYPE|<!ENTITY/i.test(text)) throw new Error("Unsupported XML declaration.");
  let problem = false;
  const doc = new DOMParser({onError: () => {problem = true;}}).parseFromString(text, "application/xml");
  if (problem || !doc.documentElement) throw new Error("Invalid workbook XML.");
  return doc;
}
function children(element: Element, name: string) {
  return Array.from(element.childNodes).filter((node): node is Element => node.nodeType === 1 && (node as Element).localName === name);
}
function columnNumber(address: string) {
  return [...address.replace(/\d/g, "")].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);
}
async function xmlPart(zip: JSZip, path: string) {
  const text = await zip.file(path)?.async("string");
  if (!text) throw new Error(`Missing workbook part: ${path}`);
  return parseXml(text);
}
// Preserve the complete original package, including printerSettings binary, images,
// styles, formula definitions and other parts ExcelJS may not serialize faithfully.
// ExcelJS is used for read-only inspection, merged-cell resolution and validation.
export async function patchWorkbook(source: Buffer, validated: CellMapping[], values: Record<string, DocumentValue>) {
  return patchWorkbookCells(source, validated.flatMap(mapping => {
    const value = values[mapping.canonicalKey];
    return value === null || value === undefined || value === "" ? [] : [{worksheet: mapping.worksheet, cell: mapping.cell, value}];
  }));
}

export type WorkbookCellEdit = {worksheet: string; cell: string; value: DocumentValue};

// Callers must validate worksheet/cell targets and types before using this low-level writer.
// Unlike generation, an explicit null edit clears a cell while preserving its style.
export async function patchWorkbookCells(source: Buffer, edits: WorkbookCellEdit[]) {
  if (!edits.length) return source;
  const zip = await JSZip.loadAsync(source);
  const workbook = await xmlPart(zip, "xl/workbook.xml");
  const rels = await xmlPart(zip, "xl/_rels/workbook.xml.rels");
  const sheets = Array.from(workbook.getElementsByTagNameNS(SS, "sheet"));
  const relationships = Array.from(rels.getElementsByTagNameNS("*", "Relationship"));
  const serializer = new XMLSerializer();
  const changed = new Set<string>();
  for (const name of new Set(edits.map(row => row.worksheet))) {
    const sheet = sheets.find(el => el.getAttribute("name") === name);
    const id = sheet?.getAttributeNS(REL, "id");
    const relationship = relationships.find(el => el.getAttribute("Id") === id);
    const target = relationship?.getAttribute("Target");
    if (!target || relationship?.getAttribute("TargetMode") === "External") throw new Error("Worksheet relationship is invalid.");
    const path = target.startsWith("/") ? target.slice(1) : posix.normalize(posix.join("xl", target));
    if (!/^xl\/worksheets\/[^/]+\.xml$/.test(path)) throw new Error("Unsupported worksheet path.");
    const doc = await xmlPart(zip, path);
    const data = doc.getElementsByTagNameNS(SS, "sheetData")[0];
    if (!data) throw new Error("Missing worksheet data.");
    let edited = false;
    const dimension = doc.getElementsByTagNameNS(SS, "dimension")[0];
    const bounds = (dimension?.getAttribute("ref") ?? "").split(":");
    let dimensionExceeded = false;
    for (const mapping of edits.filter(row => row.worksheet === name)) {
      const value = mapping.value;
      if (typeof value === "number" && !Number.isFinite(value)) throw new Error("Invalid numeric value.");
      const rowNumber = Number(mapping.cell.replace(/^[A-Z]+/, ""));
      const first = bounds[0], last = bounds[bounds.length - 1];
      const mappedColumn = columnNumber(mapping.cell);
      if (dimension && (rowNumber < Number(first.replace(/^[A-Z]+/, "")) || rowNumber > Number(last.replace(/^[A-Z]+/, "")) || mappedColumn < columnNumber(first) || mappedColumn > columnNumber(last))) dimensionExceeded = true;
      const rows = children(data, "row");
      let row = rows.find(el => Number(el.getAttribute("r")) === rowNumber);
      if (!row) {
        row = doc.createElementNS(SS, "row"); row.setAttribute("r", String(rowNumber));
        data.insertBefore(row, rows.find(el => Number(el.getAttribute("r")) > rowNumber) ?? null);
      }
      const cells = children(row, "c");
      let cell = cells.find(el => el.getAttribute("r") === mapping.cell);
      if (!cell) {
        cell = doc.createElementNS(SS, "c"); cell.setAttribute("r", mapping.cell);
        row.insertBefore(cell, cells.find(el => columnNumber(el.getAttribute("r") ?? "") > columnNumber(mapping.cell)) ?? children(row, "extLst")[0] ?? null);
      }
      if (children(cell, "f").length) throw new Error(`Cannot replace formula ${name}!${mapping.cell}`);
      for (const child of [...children(cell, "v"), ...children(cell, "is")]) cell.removeChild(child);
      // Preserve original style index and all unrelated cell metadata. Text is always inline, never executable.
      if (value === null) {
        cell.removeAttribute("t");
      } else if (typeof value === "string") {
        cell.setAttribute("t", "inlineStr");
        const inline = doc.createElementNS(SS, "is"), text = doc.createElementNS(SS, "t");
        text.setAttributeNS("http://www.w3.org/XML/1998/namespace", "xml:space", "preserve");
        text.appendChild(doc.createTextNode(value.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, "").slice(0, 32767))); inline.appendChild(text);
        cell.insertBefore(inline, children(cell, "extLst")[0] ?? null);
      } else {
        cell.setAttribute("t", typeof value === "boolean" ? "b" : "n");
        const v = doc.createElementNS(SS, "v"); v.appendChild(doc.createTextNode(typeof value === "boolean" ? (value ? "1" : "0") : String(value)));
        cell.insertBefore(v, children(cell, "extLst")[0] ?? null);
      }
      edited = true;
    }
    if (edited) {
      // Existing sheets can contain blank cells beyond their saved dimension. Excel
      // recomputes the optional dimension when opening the workbook.
      if (dimension && dimensionExceeded) dimension.parentNode?.removeChild(dimension);
      zip.file(path, serializer.serializeToString(doc)); changed.add(path);
    }
  }
  const calc = workbook.getElementsByTagNameNS(SS, "calcPr")[0];
  if (calc && changed.size) { calc.setAttribute("fullCalcOnLoad", "1"); zip.file("xl/workbook.xml", serializer.serializeToString(workbook)); changed.add("xl/workbook.xml"); }
  const output = await zip.generateAsync({type: "nodebuffer", compression: "DEFLATE"});
  // Verify all unrelated parts remain byte-identical. No workbook round trip.
  const before = await JSZip.loadAsync(source), after = await JSZip.loadAsync(output);
  for (const path of Object.keys(before.files)) {
    if (before.files[path].dir || changed.has(path)) continue;
    if (!after.file(path) || !(await before.files[path].async("nodebuffer")).equals(await after.files[path].async("nodebuffer"))) throw new Error(`Workbook preservation check failed: ${path}`);
  }
  return output;
}
