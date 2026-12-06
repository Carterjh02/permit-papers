# Workbook preview and flat approved company documents

Apply on top of MultiFormat-Update and Mapping-Approval-Fix (including your local TypeScript fixes). No dependencies or database migration are added.

## Workbook viewer
The job Preview Documents screen opens generated XLSX files in a same-origin iframe. Open launches the editor in a separate tab; the existing Download link retrieves the unedited output. The iframe has sheet tabs, row and column headers, approximate sizing and styles, merged cells, and a cell-value editor. Select a cell, choose its type, enter a value, and Apply. Save with changes downloads a copy of the workbook with applied edits. Save without changes returns the exact original bytes. Where supported, the browser Save As picker selects a destination. Otherwise the normal browser download settings control the location. The editor never updates the stored output or templates. Unsaved drafts are temporary. PDF preview remains unchanged.

Limits: first 120 rows and 60 columns per visible sheet, 4 MB workbook input, 1,000 cell edits. The editor is not Excel: formulas and formula ranges, protected cells and structured values are read-only; no formula calculation, image rendering, print-layout preview, layout editing or formula authoring. The existing OOXML patcher preserves unrelated package parts, including images and print settings. Open downloaded workbooks in Excel to check exact visual fidelity. The API checks session, current company membership and job/document relationship; edits are validated server-side and fingerprinted against the current generated file.

## Approval storage
New approvals are stored in `companies` bucket at `<companyCode>/documents/<filename>`. If that path is already registered or occupied, a numbered filename is used, never overwritten. Revision approval continues archiving the previous version while keeping its bytes and old job references intact. Existing approvals at `.../documents/approved/<UUID>/<filename>` are shown directly under Company Documents in the job Folder Browser Panel; their physical paths are unchanged. Master management views retain historical folders so old versions can still be inspected. Backend eligibility remains in effect. No storage move, deletion, or DB backfill is performed.

## Install and test
Stop dev server; extract this patch at the project root. Run `pnpm exec tsc --noEmit` and `pnpm dev`. Optional local regression script (requires original LockTight workbook):

```
pnpm exec tsx scripts/test-workbook-preview.ts "$env:USERPROFILE\Downloads\LockTight Measure Sheet.xlsx"
```

1. Open an existing generated workbook, edit a merged anchor, apply, save both ways, and compare in Excel. Check image, styles and print preview. Test a formula cell if present.
2. Check existing approved workbook appears directly under Company Documents, select and generate it again.
3. Approve a new workbook and inspect the physical storage path. Approve a same-named document/revision and ensure older bytes are not replaced. Existing PDFs should still preview.
4. Check access with a different company's account; the workbook API must reject the request.

Syntax transpilation and isolated folder flattening checks were performed in the patch-generation environment. Full dependency typecheck, actual workbook regression script, browser Save As and Supabase tests must be run locally.
