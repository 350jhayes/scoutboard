/**
 * Proves src/proxy.ts protects app pages and /admin, using real encrypted session cookies.
 */
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { describe, expect, it } from "vitest";
import { ROLES, type Role } from "@/lib/auth/roles";
import { config, proxy } from "@/proxy";
import { makeRequest, sessionCookie } from "../tests/helpers/session";

const ID = "6650f0c1a2b3c4d5e6f70812";

async function visit(path: string, role?: Role, opts: { secure?: boolean } = {}) {
  const cookie = role ? await sessionCookie({ id: ID, role }, { secure: opts.secure }) : undefined;
  const headers: Record<string, string> = opts.secure ? { "x-forwarded-proto": "https" } : {};
  return proxy(makeRequest(path, { cookie, headers }));
}

function redirectTarget(res: Response): string | null {
  const location = res.headers.get("location");
  if (!location) return null;
  const url = new URL(location);
  return `${url.pathname}${url.search}`;
}

describe("proxy: signed-out visitors", () => {
  it.each([
    "/dashboard",
    "/admin",
    "/admin/users",
    "/players/123",
    "/reports",
    "/reports/new",
    "/boards",
    "/watchlists",
  ])("redirects %s to sign-in", async (path) => {
    const res = await visit(path);
    expect(res.status).toBe(307);
    expect(redirectTarget(res)).toBe(`/sign-in?callbackUrl=${encodeURIComponent(path)}`);
  });

  it("allows the sign-in page", async () => {
    const res = await visit("/sign-in");
    expect(redirectTarget(res)).toBeNull();
    expect(res.headers.get("x-middleware-next")).toBe("1");
  });

  it("treats a forged cookie as signed out", async () => {
    const forged = await sessionCookie(
      { id: ID, role: ROLES.ADMIN },
      { secret: "an-attacker-secret-that-is-32-chars-long" },
    );
    const res = await proxy(makeRequest("/admin/users", { cookie: forged }));
    expect(redirectTarget(res)).toBe("/sign-in?callbackUrl=%2Fadmin%2Fusers");
  });
});

describe("proxy: signed-in users", () => {
  it.each([ROLES.GM, ROLES.SCOUT, ROLES.ANALYST, ROLES.COACH])(
    "sends a %s away from /admin to /forbidden",
    async (role) => {
      expect(redirectTarget(await visit("/admin/users", role))).toBe("/forbidden");
    },
  );

  it("lets an admin into /admin", async () => {
    const res = await visit("/admin/users", ROLES.ADMIN);
    expect(redirectTarget(res)).toBeNull();
    expect(res.headers.get("x-middleware-next")).toBe("1");
  });

  it("lets any role into regular app pages", async () => {
    expect(redirectTarget(await visit("/dashboard", ROLES.COACH))).toBeNull();
    expect(redirectTarget(await visit("/reports", ROLES.COACH))).toBeNull();
  });

  it("keeps coaches out of the report editor", async () => {
    expect(redirectTarget(await visit("/reports/new", ROLES.COACH))).toBe("/forbidden");
    expect(redirectTarget(await visit("/reports/new", ROLES.SCOUT))).toBeNull();
  });

  it("bounces signed-in users from sign-in to the dashboard", async () => {
    expect(redirectTarget(await visit("/sign-in", ROLES.SCOUT))).toBe("/dashboard");
  });

  it("reads the Secure-prefixed cookie on https (production)", async () => {
    expect(redirectTarget(await visit("/admin/users", ROLES.ADMIN, { secure: true }))).toBeNull();
    expect(redirectTarget(await visit("/admin/users", ROLES.SCOUT, { secure: true }))).toBe(
      "/forbidden",
    );
  });
});

describe("proxy: matcher", () => {
  it.each(["/", "/dashboard", "/admin", "/admin/users", "/sign-in", "/forbidden"])(
    "runs on %s",
    (url) => {
      expect(unstable_doesMiddlewareMatch({ config, url })).toBe(true);
    },
  );

  it.each(["/api/me", "/api/auth/session", "/_next/static/chunk.js", "/favicon.ico"])(
    "skips %s (API routes are protected by withApi)",
    (url) => {
      expect(unstable_doesMiddlewareMatch({ config, url })).toBe(false);
    },
  );
});
