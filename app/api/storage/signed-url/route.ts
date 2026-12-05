import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/auth-options";
import { supabaseServer } from "@/lib/supabaseServer";
import { cleanStoragePath, templateSource } from "@/lib/documents/templateStorage";

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (session?.user.role !== "master") return NextResponse.json({ error: "Master access required." }, { status: 403 });
  try {
    const { bucket, path } = await req.json();
    if (bucket !== "templates" && bucket !== "companies") throw new Error("Invalid bucket.");
    const source = templateSource(path.startsWith(`${bucket}/`) ? path : `${bucket}/${cleanStoragePath(path)}`);
    const { data, error } = await supabaseServer.storage.from(source.bucket).createSignedUrl(source.path, 3600);
    if (error || !data?.signedUrl) throw new Error("Unable to sign template URL.");
    return NextResponse.json({ url: data.signedUrl });
  } catch (err) { console.error("Template signing failed", err); return NextResponse.json({ error: "Template URL could not be created." }, { status: 400 }); }
}
