import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/auth-options";
import { prisma } from "@/lib/prisma";
import { supabaseServer } from "@/lib/supabaseServer";
import { detectCounty } from "@/lib/propertyAppraiser/detectCounty";
import { normalizeAddress } from "@/lib/propertyAppraiser/normalizeAddress";
import type { ParsedPAData } from "@/lib/propertyAppraiser/types";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    const body = await req.json();
    const { jobId } = body;
    if (typeof jobId !== "string") return NextResponse.json({ error: "Invalid job ID" }, { status: 400 });
    const job = await prisma.job.findUnique({ where: { id: jobId }, include: { company: true } });
    if (!job || !(session.user.role === "master" || session.user.companyId === job.companyId || session.user.activeCompanyId === job.companyId)) return NextResponse.json({ error: "Job not found or access denied" }, { status: 404 });
    const address = typeof body.address === "string" ? normalizeAddress(body.address.trim()) : "";
    const city = typeof body.city === "string" ? body.city.trim() : "";
    const state = typeof body.state === "string" ? body.state.toUpperCase() : "";
    const zip = typeof body.zip === "string" ? body.zip.trim() : "";
    const county = detectCounty({ address, city, state, zip: zip.slice(0,5), county: typeof body.county === "string" ? body.county : undefined });
    if (!address || address.length > 300 || !city || state !== "FL" || !/^\d{5}(?:-\d{4})?$/.test(zip) || !county) return NextResponse.json({ error: "Invalid Florida property address or county" }, { status: 400 });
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
    if (!response.ok || !result.parsed) return NextResponse.json({ error: result.error || "Property search failed" }, { status: 502 });
    if (result.jobId !== job.id || result.companyCode !== companyCode || result.jobNumber !== job.jobNumber) throw new Error("Scraper returned mismatched job context");
    const parsed: ParsedPAData = result.parsed;
    if (!parsed.street && !parsed.folio && !parsed.ownerName) return NextResponse.json({ error: "No property information returned" }, { status: 502 });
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
    return NextResponse.json({ county, parsed, sketchUrl });
  } catch (error) {
    console.error("Property appraiser search failed", error);
    return NextResponse.json({ error: "Property appraiser search failed. Check server logs." }, { status: 502 });
  }
}
