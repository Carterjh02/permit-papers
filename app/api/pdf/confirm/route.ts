import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/auth-options";
import { prisma } from "@/lib/prisma";
// app/api/pdf/confirm/route.ts
import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabaseServer";
import { base64ToBuffer } from "@/lib/pdf/pdfUtils";

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) return NextResponse.json({error: "Sign in required."}, {status: 401});
    const { jobId, templateName, pdfBase64 } = await req.json();
    if (typeof jobId !== "string" || typeof templateName !== "string" || !/^[a-zA-Z0-9._ -]{1,180}$/.test(templateName) || typeof pdfBase64 !== "string" || pdfBase64.length > 5500000) return NextResponse.json({error: "Invalid PDF payload."}, {status: 400});
    const job = await prisma.job.findUnique({where: {id: jobId}, select: {companyId: true}});
    if (!job || (session.user.role !== "master" && session.user.companyId !== job.companyId)) return NextResponse.json({error: "Forbidden."}, {status: 403});

    const buffer = base64ToBuffer(pdfBase64);

    if (buffer.subarray(0, 5).toString() !== "%PDF-") return NextResponse.json({error: "Invalid PDF."}, {status: 400});
    const filePath = `jobs/${jobId}/${templateName}-${Date.now()}.pdf`;

    const { error } = await supabaseServer.storage
      .from("generated")
      .upload(filePath, buffer, {
        contentType: "application/pdf",
      });

    if (error) {
      console.error(error);
      return NextResponse.json(
        { error: "Failed to save PDF" },
        { status: 500 }
      );
    }

    return NextResponse.json({
      message: "PDF saved",
      filePath,
    });
  } catch (err) {
    console.error(err);
    return NextResponse.json(
      { error: "Server error saving PDF" },
      { status: 500 }
    );
  }
}
