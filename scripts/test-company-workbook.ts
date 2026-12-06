/** Non-destructive local test; no Supabase connection or real job data required.
 * pnpm exec tsx scripts/test-company-workbook.ts "C:\path\LockTight Measure Sheet.xlsx"
 */
import { readFile, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { strict as assert } from "node:assert";
import { loadWorkbook, verifyRoundTrip, generateExcel, inspectWorkbook, type CellMapping } from "../lib/documents/excel";
import JSZip from "jszip";
async function main() {
  const input = process.argv[2];
  if (!input) throw new Error("Pass a path to the original XLSX workbook.");
  const original = await readFile(input);
  const book = await loadWorkbook(original);
  const report = await inspectWorkbook(original);
  console.log("Worksheets:", report.map(s=>`${s.name} (${s.rowCount} x ${s.columnCount} preview)`).join(", "));
  // Evaluate ExcelJS alone first, including binary printer settings and media.
  try {
    const roundTrip = Buffer.from(await book.xlsx.writeBuffer());
    await verifyRoundTrip(original, roundTrip);
    console.log("ExcelJS round-trip checks passed (not a complete visual equivalence guarantee).");
  } catch (error) { console.warn("ExcelJS round-trip limitation:", error instanceof Error ? error.message : String(error)); }
  // This fixture uses only sample cells for the supplied LockTight workbook.
  // Production mappings are selected by the administrator, not hardcoded here.
  const sheet = book.getWorksheet("Sheet1");
  if (!sheet || !basename(input).toLowerCase().includes("locktight")) {
    console.log("For non-LockTight workbooks, use the mapping UI for actual cell selection and test generation.");
    return;
  }
  const mappings: CellMapping[] = [
    {targetType:"cell", worksheet:sheet.name, cell:"C3", canonicalKey:"customer_name"},
    {targetType:"cell", worksheet:sheet.name, cell:"C4", canonicalKey:"customer_address_street"},
    {targetType:"cell", worksheet:sheet.name, cell:"N3", canonicalKey:"job_number"},
  ];
  const generated = await generateExcel(original, mappings, {customer_name:"Sample & Test <customer>", customer_address_street:"=literal text, not a formula", job_number:123});
  const result = await loadWorkbook(generated);
  assert.equal(result.getWorksheet(sheet.name)?.getCell("C3").value,"Sample & Test <customer>");
  assert.equal(result.getWorksheet(sheet.name)?.getCell("C4").value,"=literal text, not a formula");
  assert.equal(result.getWorksheet(sheet.name)?.getCell("N3").value,123);
  const a=await JSZip.loadAsync(original),b=await JSZip.loadAsync(generated);
  for (const name of Object.keys(a.files)) if (!a.files[name].dir && !["xl/workbook.xml","xl/worksheets/sheet1.xml"].includes(name)) assert.deepEqual(await a.files[name].async("nodebuffer"), await b.files[name].async("nodebuffer"),name);
  const out=join(dirname(input),basename(input,".xlsx")+"-PermitPapers-test.xlsx");
  await writeFile(out,generated,{flag:"wx"});
  console.log("Targeted XLSX generation passed. Open the output in Excel and check print preview:",out);
}
main().catch(error=>{console.error(error);process.exitCode=1;});
