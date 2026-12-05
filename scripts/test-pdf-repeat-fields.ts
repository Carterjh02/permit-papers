// pnpm exec tsx scripts/test-pdf-repeat-fields.ts [optional path to original PSL template]
// Uses synthetic values; does not access storage or the database.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PDFDocument, StandardFonts, type PDFTextField } from "pdf-lib";
import { fillPdf } from "../lib/pdf/fillPdf";
import { autoMapFields } from "../lib/mapping/autoMapping";
import type { FormattingPreferences } from "../lib/utils/formatters";

const formattingPrefs: FormattingPreferences = {
  addressFormat: "usps", addressCase: "upper", nameFormat: "first-last",
  nameCase: "upper", phoneFormat: "dashes", documentFont: "inter",
};
const company = { company_name: "EXAMPLE WINDOWS, DOORS, AND ROOFING COMPANY INC." };
const job = {
  customer_name: "EXAMPLE OWNER", customer_phone: "407-555-0100",
  customer_address_street: "100 EXAMPLE STREET", customer_address_city: "EXAMPLE CITY",
  customer_address_state: "FL", customer_address_zip: "12345",
  customer_tax_folio: "123-456-789", job_price: "$ 1000",
};
const address = "100 EXAMPLE STREET, EXAMPLE CITY, FL, 12345";
function fontSize(field: PDFTextField) {
  const match = field.acroField.getDefaultAppearance()?.match(/\/\S+\s+([\d.]+)\s+Tf/);
  assert.ok(match, `No font size for ${field.getName()}`);
  return Number(match[1]);
}
async function fill(buffer: Buffer, fieldMappings: Record<string, string> = {}) {
  const source = await PDFDocument.load(buffer);
  const autoMapped = autoMapFields(source.getForm().getFields().map(f => f.getName()));
  return PDFDocument.load(await fillPdf({ templateBuffer: buffer, autoMapped, fieldMappings, company, job, formattingPrefs }));
}
async function main() {
  const doc = await PDFDocument.create();
  const page = doc.addPage([612, 792]);
  const form = doc.getForm();
  const font = await doc.embedStandardFont(StandardFonts.Helvetica);
  const names = [
    "customer_address_full", "customer_address_full1", "customer_address_full#2",
    "customer_name#1", "customer_name2", "company_name1", "customer_phone1", "customer_phone2",
    "customer_phone#1", "customer_phone1#2", "customer_tax_folio1", "customer_tax_folio2#3",
    "customer_tax_folio#4", "customer_tax_folio21", "customer_name#unknown", "unknown1",
    "Owner address alias", "customer_address_zip2", "customer_address_zip#3",
  ];
  names.forEach((name, i) => {
    const field = form.createTextField(name);
    const width = name === "customer_address_full1" ? 145 : 350;
    field.addToPage(page, { x: 30, y: 750 - i * 37, width, height: 20, font, borderWidth: 0 });
  });
  const output = (await fill(Buffer.from(await doc.save()), { "Owner address alias": "customer_address_full#5" })).getForm();
  const field = (name: string) => output.getTextField(name);
  const value = (name: string) => field(name).getText();
  for (const name of ["customer_address_full", "customer_address_full1", "customer_address_full#2", "Owner address alias"]) assert.equal(value(name), address);
  assert.equal(fontSize(field("customer_address_full")), 10);
  assert.ok(fontSize(field("customer_address_full1")) < fontSize(field("customer_address_full")));
  assert.equal(value("customer_name#1"), job.customer_name);
  assert.equal(value("customer_name2"), job.customer_name);
  assert.equal(value("company_name1"), company.company_name);
  assert.equal(value("customer_phone1"), "407");
  assert.equal(value("customer_phone2"), "555-0100");
  assert.equal(value("customer_phone#1"), job.customer_phone);
  assert.equal(value("customer_phone1#2"), "407");
  assert.equal(value("customer_tax_folio1"), "123");
  assert.equal(value("customer_tax_folio2#3"), "456");
  assert.equal(value("customer_tax_folio#4"), job.customer_tax_folio);
  for (const name of ["unknown1", "customer_tax_folio21", "customer_name#unknown"]) assert.ok(!value(name));
  assert.equal(value("customer_address_zip2"), "12345");
  assert.equal(value("customer_address_zip#3"), "12345");
  if (process.argv[2]) {
    const actual = (await fill(await readFile(process.argv[2]))).getForm();
    assert.equal(actual.getTextField("customer_address_full").getText(), address);
    assert.equal(actual.getTextField("customer_address_full1").getText(), address);
    const contractor = actual.getTextField("company_name");
    assert.equal(contractor.getText(), company.company_name);
    console.log("Original PSL template test passed; contractor font:", fontSize(contractor), "multiline:", contractor.isMultiline());
  }
  console.log("PDF repeat-field regression tests passed.");
}
main().catch(error => { console.error(error); process.exitCode = 1; });
