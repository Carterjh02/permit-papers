import { NextResponse } from "next/server";
import { getVerifiedSession } from "@/lib/security/session";

import {consumeLimit} from "@/lib/security/throttle";
import {requirePrivateCompanyStorage} from "@/lib/documents/privateStorage";
import { prisma } from "@/lib/prisma";
import { supabaseServer } from "@/lib/supabaseServer";
import { detectCounty } from "@/lib/propertyAppraiser/detectCounty";
import { checkPropertyAddress } from "@/lib/propertyAppraiser/normalizeAddress";
import type { ParsedPAData } from "@/lib/propertyAppraiser/types";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function POST(req: Request) {
  try {
    const session = await getVerifiedSession();
    if (!session?.user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    if (!(await consumeLimit("pa-user",session.user.id,35,60))) return NextResponse.json({error:"Too many property searches. Try again shortly."},{status:429});
    const body = await req.json();
    const { jobId } = body;
    if (typeof jobId !== "string") return NextResponse.json({ error: "Invalid job ID" }, { status: 400 });
    const job = await prisma.job.findUnique({ where: { id: jobId }, include: { company: true } });
    if (!job || !(session.user.role === "master" || session.user.companyId === job.companyId)) return NextResponse.json({ error: "Job not found or access denied" }, { status: 404 });
    const address = typeof body.address === "string" ? body.address.trim() : "";
    const city = typeof body.city === "string" ? body.city.trim() : "";
    const state = typeof body.state === "string" ? body.state.toUpperCase() : "";
    const zip = typeof body.zip === "string" ? body.zip.trim() : "";
    const county = detectCounty({ address, city, state, zip: zip.slice(0,5), county: body.acceptedCorrection === true && typeof body.county === "string" ? body.county : undefined });
    if (!address || address.length > 300 || !city || state !== "FL" || !/^\d{5}(?:-\d{4})?$/.test(zip) || !county) return NextResponse.json({ error: "Invalid Florida property address or county" }, { status: 400 });
    await requirePrivateCompanyStorage();
    const url = process.env.SCRAPER_URL || process.env.NEXT_PUBLIC_SCRAPER_URL;
    const secret = process.env.PA_SCRAPER_SECRET;
    if (!url || !secret) return NextResponse.json({ error: "Property appraiser service is not configured" }, { status: 503 });
    const companyCode = job.company.companyCode;
    const response = await fetch(`${url.replace(/\/$/, "")}/pa-search`, {
      method: "POST", headers: { "Content-Type": "application/json", "x-pa-secret": secret },
      body: JSON.stringify({ county, address, city, state, zip, jobId: job.id, companyId: job.companyId, companyCode, jobNumber: job.jobNumber }),
      cache: "no-store", signal: AbortSignal.timeout(105000),
    });
    const result = await response.json();
    if (!response.ok) return NextResponse.json({ error: "Property search failed" }, { status: 502 });
    if (result.jobId !== job.id || result.companyCode !== companyCode || result.jobNumber !== job.jobNumber ||
        typeof result.county !== "string" || result.county.toLowerCase() !== county.toLowerCase()) {
      throw new Error("Scraper returned mismatched job context");
    }
    const auditedCounty = ["broward", "palmbeach", "martin", "saintlucie"].includes(county.toLowerCase());
    const requested = { street: address, city, zip };
    if (result.status === "confidential" || result.status === "not_found") {
      // Return only the notice and a verified official public URL, before any
      // signing, parsing or writes. Never accept a redirect or arbitrary link.
      if (county.toLowerCase() !== "palmbeach" || typeof result.propertyUrl !== "string") {
        throw new Error("Invalid public property search notice");
      }
      const publicUrl = new URL(result.propertyUrl);
      const keys: string[] = [];
      publicUrl.searchParams.forEach((_value, key) => keys.push(key));
      const validPath = result.status === "confidential"
        ? publicUrl.pathname === "/Property/Details" && keys.length === 1 && /^([0-9]{17}|R[0-9]+)$/i.test(publicUrl.searchParams.get("parcelId") ?? "")
        : publicUrl.pathname === "/MasterSearch/SearchResults" && keys.length === 2 && publicUrl.searchParams.get("propertyType") === "RE" && !!publicUrl.searchParams.get("searchvalue");
      if (publicUrl.origin !== "https://pbcpao.gov" || publicUrl.username || publicUrl.password || publicUrl.hash || !validPath) {
        throw new Error("Invalid public property search URL");
      }
      return NextResponse.json({ status: result.status, county, propertyUrl: publicUrl.href });
    }
    if (result.status === "address_mismatch") {
      // This is a recoverable search outcome, not successful property data.
      // Revalidate it against the submitted street/unit and return before any writes.
      const suggested = result.suggestedAddress;
      if (!auditedCounty || !suggested || typeof suggested.street !== "string" ||
          typeof suggested.city !== "string" || typeof suggested.zip !== "string" || suggested.state !== "FL") {
        throw new Error("Invalid address correction from scraper");
      }
      const correction = checkPropertyAddress(requested, suggested);
      if (!correction) throw new Error("Scraper returned an address correction with no verified difference");
      return NextResponse.json({ county, ...correction });
    }
    if (!result.parsed || (result.status !== undefined && result.status !== "success")) {
      return NextResponse.json({ error: "No property information returned" }, { status: 502 });
    }
    const parsed: ParsedPAData = result.parsed;
    if (!parsed.street && !parsed.folio && !parsed.ownerName) return NextResponse.json({ error: "No property information returned" }, { status: 502 });
    // A success response must not conceal a mismatch (including mixed-version deployments).
    if (auditedCounty && checkPropertyAddress(requested, parsed)) {
      throw new Error("Scraper returned an unconfirmed address correction");
    }
    let sketchUrl: string | null = null;
    let sketchPath: string | null = null;
    const prefix = `${companyCode}/jobs/${job.jobNumber}/`;
    if (parsed.sketchPath) {
      const path = parsed.sketchPath;
      if (typeof path !== "string" || !path.startsWith(prefix) || !/^pa-sketch-[a-f0-9-]{36}\.png$/.test(path.slice(prefix.length))) throw new Error("Unexpected sketch storage path");
      const { data, error } = await supabaseServer.storage.from("companies").createSignedUrl(path, 3600);
      if (error || !data?.signedUrl) parsed.sketchWarning = "Sketch uploaded but could not be opened. Check storage configuration.";
      else { sketchPath = path; sketchUrl = data.signedUrl; }
    }
    if (county.toLowerCase() === "palmbeach" && !parsed.street) return NextResponse.json({ error: "Palm Beach did not return a property location address." }, { status: 502 });
    if (typeof parsed.yearBuilt !== "number" || !Number.isInteger(parsed.yearBuilt) || parsed.yearBuilt < 1000 || parsed.yearBuilt > new Date().getFullYear() + 1) delete parsed.yearBuilt;
    parsed.city ??= city;
    parsed.zip ??= zip.slice(0,5);
    // Keep the existing immediate PA persistence behavior. The form can then be edited and saved normally.
    await prisma.job.update({ where: { id: job.id }, data: {
      customerName: parsed.ownerName ?? undefined, customerAddress: parsed.street ?? undefined,
      customerCity: parsed.city, customerState: "FL", customerZip: parsed.zip,
      taxFolioNumber: parsed.folio ?? undefined, legalDescription: parsed.legalDescription ?? undefined,
      municipality: parsed.municipality ?? null, yearBuilt: parsed.yearBuilt ?? null, paSketchPath: sketchPath,
    }});
    return NextResponse.json({ status: "success", county, parsed, sketchUrl });
  } catch (error) {
    console.error("Property appraiser search failed", error);
    return NextResponse.json({ error: "Property appraiser search failed. Check server logs." }, { status: 502 });
  }
}
