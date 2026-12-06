# PermitPapers: company document requests and XLSX integration

This is a consolidated **development/testing patch** based on `PermitPapers-Company-Documents-Audit(1).zip`. It contains changed/new files only, with paths relative to the project root. It does not contain credentials, customer workbooks, node_modules, generated Prisma clients or build output. The pnpm lockfile must be regenerated locally after installing the three new dependencies.

## Before testing

1. Stop the development server. Commit your current changes locally or otherwise back up the working tree. Back up the database through Supabase before applying the new migration. Your two prior job-field migrations were already applied; do not reset the database.
2. Extract this ZIP over the project root. Run `pnpm install --no-frozen-lockfile`, `pnpm exec prisma validate`, `pnpm exec prisma generate` and `pnpm exec tsc --noEmit`. Stop on any failure; do not deploy to production.
3. Review `prisma/migrations/20261205220000_company_document_workflow/migration.sql` and run `pnpm exec prisma migrate deploy`. Run `pnpm exec prisma migrate status` and verify all migrations are applied.
4. Verify `companies` is a **private** Supabase Storage bucket and its policies do not grant unauthenticated or cross-company access. New company uploads refuse to proceed if the bucket is public or its privacy cannot be confirmed. No bucket settings/policies are changed by the migration. Existing logos/snippets use signed URLs. If you find broad policies, review them before using real customer information. Read-only SQL to inspect current settings:
   ```sql
   SELECT id, public FROM storage.buckets WHERE id = 'companies';
   SELECT policyname, roles, cmd, qual, with_check
   FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects';
   ```
5. Run `pnpm dev` and use test accounts/jobs first.

## Acceptance tests

- Company admin: Company > Company Documents > Request Document Mapping. Upload the original `.xlsx`, add name and instructions, submit. A regular company user can see the request but cannot submit, map, approve or download private originals. The document must not be visible in the job folder browser until approval.
- Master: Requests tab/bell on login shows submitted company requests. Review request, download original, open mapping. Set a fee, mark Paid or Waived, save review. Click worksheet cells (or type a cell address), choose canonical keys, Assign cell, Save mappings. Test using synthetic data or a job from the same company. Download the test, inspect content and print preview in Excel. Approve. Pending originals remain unchanged and separate.
- Company user: Create/edit a test job, Add Document, expand Company Documents > approved > version ID folder, select the approved workbook and a normal public PDF. Save & Preview. Both outputs should be present; Excel is download-only. Verify source workbook remains unchanged.
- Master direct upload: Requests > Upload company document directly. Select the company. The direct draft begins with payment waived and is invisible to company users until approval. Map, save, test, approve. Also reachable from Master Templates or the company management page. Confirm job selection and generation again.
- Batch: select open requests in the queue and click Map selected requests; the existing batch route hosts a sequential/tabbed PDF/XLSX mapping editor. Save and test each document individually. The old public PDF batch workflow remains intact.
- Revision: submit another file selecting the previous active document in the revision dropdown. Existing active version remains available until approval of the new version. Existing jobs keep their old template reference and can regenerate archived versions if retained. Newly selected documents must use an active version. Approved versions are immutable; the old template mapping endpoint blocks modifications to them.
- Rejection/cancel: try rejecting a request with explanation and cancelling a pending request as company admin. Both should remain unselectable. Request additional information and reply as the company admin. Try a regular user submitting, master approval while unpaid, approving after changing a mapping without retesting, and cross-company request IDs. All should fail server-side.
- Regression: public PDF upload, existing PDF mapping/batch mapping, repeated field names and dynamic shrink, generation of a normal existing PDF, legacy company PDFs, historical downloads, job removal and saving. Inspect the storage and Prisma error logs if a legacy document is not visible. Do not blindly mark all historical storage objects approved.

## Workbook evaluation

The uploaded LockTight workbook contains `xl/printerSettings/printerSettings1.bin` and an embedded image. To protect those parts, ExcelJS is used for inspection and validation, while the generation adapter uses JSZip and xmldom to edit only selected worksheet cell XML. It preserves original cell styles, all unrelated ZIP entries, drawings, media, print settings, and worksheet relationships. It does not evaluate Excel formulas; when a calculation settings element exists it requests full calculation on opening. Dates and other advanced types are not included beyond current canonical data types. Identifiers are written as text; numeric job prices/years are written as numbers. Blank/missing values leave existing cells unchanged. Merged targets resolve to the top-left cell. Formula cells cannot be mapped. Macros, executable embedded objects and external link packages are rejected. Mapping validation is capped at 1,000 entries; upload size is 4 MB. The preview is bounded to 120 rows by 60 columns per worksheet and is not a pixel-accurate Excel renderer.

To run the local ExcelJS comparison and generate a sample using the actual LockTight workbook:
```powershell
pnpm exec tsx scripts/test-company-workbook.ts "$env:USERPROFILE\Downloads\LockTight Measure Sheet.xlsx"
```
This checks ExcelJS round-tripping first and reports preservation issues, then tests the targeted XML writer. It creates a separate `-PermitPapers-test.xlsx` next to the source, without overwriting either file. Open the output in Excel and check the print preview. Adjust the path to your actual file. The sample fixture mappings in this script are for testing only, not production defaults.

## Design and compatibility decisions

- One internal `CompanyDocumentRequest` record represents either a company request or a master-created private draft (`origin=MASTER`). It is only exposed to the company when approved if master-created. A direct master upload does not require a company request.
- Each newly approved `FormTemplate` is an immutable version record. This avoids an additional version table; `supersedesTemplateId` and `versionNumber` track the chain and existing `JobDocument.templateId`/source path pin it. Old records remain intact. New versions use a stable company ID in pending paths and existing company code in approved/job paths; company code changes are blocked for companies with document request records until a coordinated storage migration exists. Old template deletion endpoints block deletion of any requested/approved/revision-referenced versions.
- Existing registered company PDFs remain eligible when their exact source path matches the company, the owner metadata is compatible, and there is evidence of mapping (explicit mapping or recognized canonical field) or a job reference in that company. No migration bulk-approves historical files. Unregistered company storage objects are not selectable. Existing historical generated files are retained. If an old unregistered source is still in use, review its registration before regenerating it. Existing public PDFs can continue using the pre-existing path-based workflow.
- Original request uploads: `{companyId}/document-requests/{requestId}/original.{pdf|xlsx}`. External prepared candidates and test outputs have separate unique paths. Approved sources: `{companyCode}/documents/approved/{templateId}/{documentName}`. Job outputs retain the existing company/job folder convention.
- Manual payment only. Approval requires paid/waived plus a successful test with current mappings. Admin changes invalidate the test if source or mapping changes. No payment processor or subscription changes.
- Existing PDF generation still calls `fillPdf` with the legacy formatted data and added canonical values. Older PDF endpoints have authentication and ownership checks; they remain available for the public PDF workflows they already served. Company documents use the current job editor. Master-only metadata and upload operations remain master-only.
- Future image insertion, named-range mappings, Word support and arbitrary coordinate-based text mapping are not included in this patch. The mapping discriminated union and format dispatcher provide extension points. The current Excel grid is read-only and displays cell text, not embedded images or faithful merged-cell geometry.

## Verification performed and limits

All changed TypeScript/TSX files were syntax-transpiled using the available TypeScript compiler. The actual targeted XLSX ZIP/XML writer was executed in isolation using JSZip 3.10.1 and xmldom 0.9.8 on the supplied LockTight workbook. Only `xl/workbook.xml` (recalculation flag) and `xl/worksheets/sheet1.xml` changed; all other original package entries were byte-identical. Sample text/number values were verified; formula-like text stayed text. Tested worksheet dimension, merged ranges, column metadata, drawing references, margins and page setup were unchanged; printer settings and image binary were unchanged.

The full project's node_modules (including ExcelJS, Prisma and Next.js), the live database and Supabase configuration are not available in the execution environment used to create this patch. Thus a complete typecheck/build, Prisma migration execution, ExcelJS-specific round-trip and end-to-end browser/authentication tests have **not** been run here. Treat this as a development candidate and perform the local checks above. Do not deploy until tests pass. No source database has been touched.
