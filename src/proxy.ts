import { NextResponse, type NextRequest } from "next/server";
import { decideAccess } from "@/lib/auth/access";
import { readSessionClaims } from "@/lib/auth/token";

/**
 * Protects every app page, including /admin. This is an optimistic check on the signed
 * session cookie (no DB call). Pages re-check with requireUser/requirePermission, and
 * API routes are protected by withApi, so the proxy is never the only gate.
 */
export async function proxy(req: NextRequest): Promise<NextResponse> {
  const claims = await readSessionClaims(req);
  const decision = decideAccess(req.nextUrl.pathname, claims?.role ?? null);

  if (decision.type === "redirect") {
    return NextResponse.redirect(new URL(decision.to, req.nextUrl.origin));
  }
  return NextResponse.next();
}

export const config = {
  // Everything except API routes (withApi handles those with JSON errors), Next internals
  // and static files.
  matcher: [
    "/((?!api|_next/static|_next/image|favicon.ico|robots.txt|.*\\.(?:svg|png|jpg|ico|webp)$).*)",
  ],
};
