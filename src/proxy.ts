import { NextResponse, type NextRequest } from "next/server";

/**
 * A private link (/w/:id?k=token) sets the workspace cookie and redirects to the clean URL.
 * The API checks the token against the stored hash on every request.
 */
export function proxy(req: NextRequest) {
  const k = req.nextUrl.searchParams.get("k");
  const m = req.nextUrl.pathname.match(/^\/w\/([0-9a-f-]{36})/i);
  if (!k || !m) return NextResponse.next();
  const url = req.nextUrl.clone();
  url.searchParams.delete("k");
  const res = NextResponse.redirect(url);
  res.cookies.set(`ws_${m[1]!.replace(/-/g, "")}`, k, {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365,
  });
  return res;
}

export const config = { matcher: "/w/:path*" };
