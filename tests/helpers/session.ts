import { encode } from "next-auth/jwt";
import { NextRequest } from "next/server";
import type { Role } from "@/lib/auth/roles";

/**
 * Mints a real, encrypted Auth.js session cookie, exactly as Auth.js would after sign-in.
 * Tests exercise the same cookie verification code that runs in production.
 */
export async function sessionCookie(
  claims: { id: string; role: Role },
  { secure = false, secret = process.env.AUTH_SECRET! } = {},
): Promise<string> {
  const name = secure ? "__Secure-authjs.session-token" : "authjs.session-token";
  const token = await encode({
    token: { sub: claims.id, id: claims.id, role: claims.role },
    secret,
    salt: name,
  });
  return `${name}=${token}`;
}

export function makeRequest(
  url: string,
  {
    method = "GET",
    cookie,
    body,
    headers = {},
  }: { method?: string; cookie?: string; body?: unknown; headers?: Record<string, string> } = {},
): NextRequest {
  const h = new Headers(headers);
  if (cookie) h.set("cookie", cookie);
  if (body !== undefined && typeof body !== "string") h.set("content-type", "application/json");
  return new NextRequest(new URL(url, "http://localhost:3000"), {
    method,
    headers: h,
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });
}
