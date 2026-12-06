/** Run with the original LockTight workbook or its generated copy. No database required. */
import { readFile } from "node:fs/promises";
import { strict as assert } from "node:assert";
import ExcelJS from "exceljs";
import JSZip from "jszip";
import { loadWorkbook } from "../lib/documents/excel";
import { readWorkbookPreview, editGeneratedWorkbook } from "../lib/documents/workbookPreview";
import { flattenApprovedCompanyFolders } from "../lib/documents/flattenCompanyDocuments";

async function main() {
  const path = process.argv[2];
  if (!path) throw new Error("Pass the LockTight workbook path.");
  const original = await readFile(path);
  const preview = await readWorkbookPreview(original, "LockTight.xlsx", "test", "Sheet1");
  const customer = preview.rows.flat().find(c => c.address === "C3" && !c.covered);
  assert(customer?.editable);
  assert.equal(customer.colSpan, 6);
  assert.deepEqual(await editGeneratedWorkbook(original, []), original);
  const output = await editGeneratedWorkbook(original, [
    {worksheet: "Sheet1", cell: "C3", value: "=literal text & sample"},
    {worksheet: "Sheet1", cell: "N3", value: 123},
  ]);
  const book = await loadWorkbook(output);
  assert.equal(book.getWorksheet("Sheet1")?.getCell("C3").value, "=literal text & sample");
  assert.equal(book.getWorksheet("Sheet1")?.getCell("N3").value, 123);
  const cleared = await editGeneratedWorkbook(output, [{worksheet: "Sheet1", cell: "C3", value: null}]);
  assert.equal((await loadWorkbook(cleared)).getWorksheet("Sheet1")?.getCell("C3").value, null);
  await assert.rejects(editGeneratedWorkbook(original, [{worksheet: "Sheet1", cell: "H3", value: "not anchor"}]));
  const a = await JSZip.loadAsync(original), b = await JSZip.loadAsync(output);
  for (const name of Object.keys(a.files)) {
    if (a.files[name].dir || ["xl/workbook.xml", "xl/worksheets/sheet1.xml"].includes(name)) continue;
    assert.deepEqual(await a.files[name].async("nodebuffer"), await b.files[name].async("nodebuffer"), name);
  }
  const formulaBook = new ExcelJS.Workbook();
  const sheet = formulaBook.addWorksheet("Test");
  sheet.getCell("A1").value = {formula: "1+1", result: 2};
  const formulaBytes = Buffer.from(await formulaBook.xlsx.writeBuffer());
  await assert.rejects(editGeneratedWorkbook(formulaBytes, [{worksheet: "Test", cell: "A1", value: 8}]));
  const folder = "COMP/documents", id = "e5d4e823-4fa7-44fd-9811-34da08ea461c";
  const oldPath = `companies/${folder}/approved/${id}/Old.xlsx`;
  const flattened = flattenApprovedCompanyFolders({name:"documents", fullPath:folder, files:[], folders:[{name:"approved", fullPath:`${folder}/approved`, files:[], folders:[{name:id, fullPath:`${folder}/approved/${id}`, folders:[], files:[{name:"Old.xlsx",path:oldPath}]}]}]});
  assert.equal(flattened.files[0]?.path, oldPath);
  assert.equal(flattened.folders.length, 0);
  console.log("Workbook editing, original bytes, merged anchors, formulas, package preservation and flattened paths passed.");
}
main().catch(err => {console.error(err); process.exitCode = 1;});
