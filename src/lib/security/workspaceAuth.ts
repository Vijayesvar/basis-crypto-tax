import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

export const cookieName = (workspaceId: string) => `ws_${workspaceId.replace(/-/g, "")}`;
/** Separate cookie for the question-only client link, so it never grants owner access. */
export const clientCookieName = (workspaceId: string) => `wc_${workspaceId.replace(/-/g, "")}`;

export function newToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function tokenMatches(token: string | undefined | null, secretHash: string): boolean {
  if (!token) return false;
  const a = Buffer.from(hashToken(token), "hex");
  const b = Buffer.from(secretHash, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

export const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: 60 * 60 * 24 * 365,
};
