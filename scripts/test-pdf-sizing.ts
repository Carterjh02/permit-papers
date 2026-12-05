// Local regression test: pnpm exec tsx scripts/test-pdf-sizing.ts
// No database, storage, or customer data is involved.
import assert from "node:assert/strict";
import { PDFDocument, PDFName, PDFString, StandardFonts, type PDFTextField } from "pdf-lib";
import { analyzeFields, createShrinker } from "../lib/pdf/dynamicShrink";

function fontSize(field: PDFTextField): number {
  const da = field.acroField.getDefaultAppearance() ?? "";
  const match = da.match(/\/\S+\s+([\d.]+)\s+Tf/);
  assert.ok(match, `No valid font appearance for ${field.getName()}`);
  return Number(match[1]);
}

async function main() {
  const doc = await PDFDocument.create();
  const page = doc.addPage([612, 792]);
  const form = doc.getForm();
  const font = await doc.embedStandardFont(StandardFonts.Helvetica);
  const add = (name: string, width: number, height: number, y: number, multiline = false) => {
    const field = form.createTextField(name);
    if (multiline) field.enableMultiline();
    field.addToPage(page, { x: 30, y, width, height, borderWidth: 0, font });
    return field;
  };
  const normal = add("normal", 250, 25, 700);
  normal.acroField.setDefaultAppearance("0 g");
  normal.acroField.getWidgets()[0].dict.set(PDFName.of("DA"), PDFString.of("0 g"));
  const repeated = add("repeated", 300, 25, 650);
  repeated.addToPage(page, { x: 30, y: 610, width: 85, height: 20, borderWidth: 0, font });
  repeated.acroField.getWidgets()[0].dict.set(PDFName.of("DA"), PDFString.of("/Helvetica 35 Tf 0 g"));
  const narrow = add("narrow", 145, 10, 560);
  const autoWrap = add("autoWrap", 145, 36, 525);
  const multi = add("multi", 140, 45, 480, true);
  const overflow = add("overflow", 15, 10, 430);
  const shrink = createShrinker(doc, font, analyzeFields(form.getFields()));
  await shrink(normal, "Short value");
  assert.equal(fontSize(normal), 10);
  await shrink(repeated, "REPEATED LONG VALUE");
  assert.ok(fontSize(repeated) < 10);
  for (const widget of repeated.acroField.getWidgets()) {
    const da = widget.dict.lookup(PDFName.of("DA"), PDFString).decodeText();
    assert.match(da, new RegExp(`\\s${fontSize(repeated)}\\s+Tf`));
  }
  const longName = "LOCK TIGHT IMPACT WINDOWS, DOORS, AND ROOFING INC.";
  await shrink(narrow, longName);
  assert.ok(fontSize(narrow) >= 4 && fontSize(narrow) < 6);
  assert.equal(narrow.getText(), longName);
  assert.equal(narrow.isMultiline(), false);
  await shrink(autoWrap, longName);
  assert.equal(autoWrap.isMultiline(), true);
  assert.ok(fontSize(autoWrap) > fontSize(narrow));
  assert.equal(autoWrap.getText(), longName);
  const paragraph = "This description wraps across multiple lines without changing the stored value.";
  await shrink(multi, paragraph);
  assert.equal(multi.getText(), paragraph);
  await assert.rejects(shrink(overflow, "This cannot possibly fit in the available space"), /PDF field overflow: PDF text does not fit/);
  const reopened = await PDFDocument.load(await doc.save());
  const saved = reopened.getForm();
  assert.equal(saved.getTextField("normal").getText(), "Short value");
  assert.equal(fontSize(saved.getTextField("normal")), 10);
  assert.equal(saved.getTextField("narrow").getText(), longName);
  assert.equal(saved.getTextField("multi").getText(), paragraph);
  assert.equal(saved.getTextField("autoWrap").isMultiline(), true);
  assert.equal(saved.getTextField("autoWrap").getText(), longName);
  console.log("PDF sizing regression tests passed.");
}

main().catch(error => { console.error(error); process.exitCode = 1; });
