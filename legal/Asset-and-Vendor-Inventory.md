# PermitPapers asset and vendor inventory

## Fonts
Inter, Roboto and Source Sans 3 are delivered locally through the @fontsource packages rather than a remote font request. License texts are in this directory. PDF standard fonts used by pdf-lib are distinct from web font files; do not claim a license to redistribute proprietary font files.

## Images and media
The supplied public/images and public/logos assets are unchanged. This source archive does not establish ownership, model releases, stock license rights, or the provenance of generated artwork. The owner should retain the source/generation history, licenses and releases for each asset and verify commercial-use rights. Government forms and county records are subject to source-specific rules; public accessibility does not necessarily establish unrestricted reuse. No unrelated stock assets were introduced. The default Next starter icons were removed as unused.

The demo video has an audio stream. Obtain a verified caption file/transcript for the actual audio and visual workflow; do not publish invented captions. Existing product images have image alternatives or appropriate decorative treatment in their original markup; verify in a screen-reader walkthrough.

## Service providers
- Vercel: hosting/CDN/technical logs.
- Supabase: Postgres, object storage; verify private buckets, role grants, backup retention and external access.
- Railway: county scraper orchestration; may process the search address and company/job identifiers; separate deployment not supplied.
- Google Cloud Vision: snippet text recognition; verify service-account scope, data handling/location and retention arrangements.
- County property appraisers: public-data lookups; observe access restrictions and do not bypass confidential property handling.
- Email provider: administrator/support correspondence; verify actual provider and contract as applicable.
- NextAuth, Prisma, React, PDF-lib, ExcelJS, JSZip etc. are libraries, not automatically independent recipients of data.

The source review found no intentionally installed advertising/optional analytics SDK. Confirm that no analytics is injected via Vercel or other live account settings and audit browser requests and cookie/storage behavior in a fresh profile. Obtain applicable processor agreements, set least-privilege credentials and confirm production logs do not expose customer data.
