import {NextRequest,NextResponse} from "next/server";
import {getToken} from "next-auth/jwt";
export async function proxy(req:NextRequest) {
  const path=req.nextUrl.pathname;
  if (path.startsWith("/api/") && !["GET","HEAD","OPTIONS"].includes(req.method)) {
    const origin=req.headers.get("origin");
    if (req.headers.get("sec-fetch-site")==="cross-site") return NextResponse.json({error:"Forbidden request origin."},{status:403});
    if (origin) {
      // Compare exact origin. Requests without Origin (e.g. non-browser tooling)
      // still need authorization at the actual API route.
      const allowed=new Set([req.nextUrl.origin]);
      if (process.env.NEXTAUTH_URL) {
        try { allowed.add(new URL(process.env.NEXTAUTH_URL).origin); } catch {}
      }
      if (!allowed.has(origin)) return NextResponse.json({error:"Forbidden request origin."},{status:403});
    }
  }
  if (path.startsWith("/dashboard") || path.startsWith("/master")) {
    let token;
    try {token=await getToken({req,secret:process.env.NEXTAUTH_SECRET});} catch {}
    if (!token?.id) return NextResponse.redirect(new URL("/login",req.url));
  }
  return NextResponse.next();
}
export const config={matcher:["/dashboard/:path*","/master/:path*","/api/:path*"]};
