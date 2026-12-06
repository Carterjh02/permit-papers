import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/auth-options";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getToken, type GetTokenParams } from "next-auth/jwt";

export async function POST(req: Request) {
  const token = await getToken({
    req: req as unknown as GetTokenParams["req"],
    secret: process.env.NEXTAUTH_SECRET,
  });

  if (!token) return new NextResponse("Unauthorized", { status: 401 });

  const role = token.role as string;
  if (role !== "master") {
    return new NextResponse("Forbidden", { status: 403 });
  }

  const body = await req.json();
  if (typeof body.path !== "string" || /^(companies\/|[^/]+\/documents\/)/.test(body.path)) return NextResponse.json({error: "Use Document Requests for company documents."}, {status: 400});

  const template = await prisma.formTemplate.create({
    data: {
      name: body.name,
      description: body.description ?? "",
      formType: body.formType ?? "",
      county: body.county ?? "",
      municipality: body.municipality ?? "",
      path: body.path,
      storagePath: body.path,
      fieldNames: [],
      mapping: {},
    },
  });

  return NextResponse.json(template);
}

export async function GET() {
  const session = await getServerSession(authOptions);
  if (session?.user.role !== "master") return NextResponse.json({error: "Master access required."}, {status: 403});

  const templates = await prisma.formTemplate.findMany({
    orderBy: { county: "asc" },
  });

  return NextResponse.json(templates);
}
