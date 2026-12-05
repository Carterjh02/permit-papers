import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/auth-options";
import { supabaseServer } from "@/lib/supabaseServer";
import { prisma } from "@/lib/prisma";
import { cleanStoragePath } from "@/lib/documents/templateStorage";

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  try {
    const { bucket, path } = await req.json();
    if (bucket !== "templates" && bucket !== "companies") return NextResponse.json({ error: "Invalid bucket." }, { status: 400 });
    const clean = path === "" || path == null ? "" : cleanStoragePath(path);
    if (bucket === "companies" && session.user.role !== "master") {
      const company = session.user.companyId ? await prisma.company.findUnique({ where: { id: session.user.companyId }, select: { companyCode: true } }) : null;
      const root = company ? `${company.companyCode}/documents` : null;
      if (!root || (clean !== root && !clean.startsWith(root + "/"))) return NextResponse.json({ error: "Company document access denied." }, { status: 403 });
    }
    const storage = supabaseServer.storage.from(bucket);
    const items = [];
    for (let offset = 0; ; offset += 100) {
      const { data, error } = await storage.list(clean, { limit: 100, offset, sortBy: { column: "name", order: "asc" } });
      if (error) throw new Error(error.message);
      items.push(...(data ?? []));
      if (!data || data.length < 100) break;
    }
    return NextResponse.json({ bucket, path: clean, prefix: clean ? clean + "/" : "", items });
  } catch (err) {
    console.error("Storage list failed", err);
    return NextResponse.json({ error: "Could not list document folder." }, { status: 500 });
  }
}
