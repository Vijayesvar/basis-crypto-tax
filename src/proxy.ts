import { NextResponse, type NextRequest } from "next/server";

/**
 * A private link (/w/:id?k=token) sets the workspace cookie and redirects to the clean URL.
 * A client link (/c/:id?k=token) does the same with the separate, question-only client cookie.
 * The API checks the token against the stored hash on every request.
 */
export function proxy(req: NextRequest) {
  const k = req.nextUrl.searchParams.get("k");
  const m = req.nextUrl.pathname.match(/^\/(w|c)\/([0-9a-f-]{36})/i);
  if (!k || !m) return NextResponse.next();
  const url = req.nextUrl.clone();
  url.searchParams.delete("k");
  const res = NextResponse.redirect(url);
  res.cookies.set(`${m[1] === "c" ? "wc" : "ws"}_${m[2]!.replace(/-/g, "")}`, k, {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365,
  });
  return res;
}

export const config = { matcher: ["/w/:path*", "/c/:path*"] };
