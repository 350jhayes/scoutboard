import { getToken } from "next-auth/jwt";
import { getEnv } from "@/lib/env";
import { isRole, type Role } from "@/lib/auth/roles";

export type SessionClaims = { id: string; role: Role };

/**
 * Must agree with how Auth.js picks cookies: Secure-prefixed cookie names on https.
 * Behind Vercel's proxy, the original protocol is in x-forwarded-proto.
 */
export function isSecureRequest(req: Request): boolean {
  const forwarded = req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  if (forwarded) return forwarded === "https";
  return new URL(req.url).protocol === "https:";
}

/**
 * Decrypts and verifies the Auth.js session cookie on a request. Used by the proxy and
 * the API wrapper, so both trust the same signed token and nothing else.
 */
export async function readSessionClaims(req: Request): Promise<SessionClaims | null> {
  const token = await getToken({
    req,
    secret: getEnv().AUTH_SECRET,
    secureCookie: isSecureRequest(req),
  });
  if (!token || typeof token.id !== "string" || !isRole(token.role)) return null;
  return { id: token.id, role: token.role };
}
