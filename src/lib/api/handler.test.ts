/**
 * Integration tests for withApi against a real (in-memory) MongoDB and real, encrypted
 * Auth.js session cookies. These prove auth and role enforcement at the API layer.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { json, withApi, type RouteContext } from "@/lib/api/handler";
import { RATE_LIMITS } from "@/lib/api/rate-limit";
import { PERMISSIONS, ROLES, type Role } from "@/lib/auth/roles";
import { User } from "@/models/User";
import { clearTestDb, startTestDb, stopTestDb } from "../../../tests/helpers/db";
import { makeRequest, sessionCookie } from "../../../tests/helpers/session";

// Error tracking is mocked: these tests check what withApi reports, not Sentry itself.
const sentry = vi.hoisted(() => ({
  captureException: vi.fn(),
  setTag: vi.fn(),
  setUser: vi.fn(),
}));
vi.mock("@sentry/nextjs", () => ({
  captureException: sentry.captureException,
  withScope: (fn: (scope: unknown) => void) =>
    fn({ setTag: sentry.setTag, setUser: sentry.setUser }),
}));

const noParams: RouteContext = { params: Promise.resolve({}) };

async function createUser(role: Role, overrides: Partial<{ active: boolean }> = {}) {
  const user = await User.create({
    email: `${role}-${Math.random().toString(36).slice(2)}@test.dev`,
    name: `Test ${role}`,
    role,
    passwordHash: "unused",
    ...overrides,
  });
  return { id: String(user._id), role };
}

async function cookieFor(role: Role, overrides?: Partial<{ active: boolean }>) {
  const user = await createUser(role, overrides);
  return { user, cookie: await sessionCookie(user) };
}

beforeAll(startTestDb);
afterAll(stopTestDb);
beforeEach(async () => {
  vi.clearAllMocks();
  await clearTestDb();
});

// A stand-in for Phase 3's approve route: same wrapper, same permission.
const approveReport = withApi(
  {
    access: { permission: PERMISSIONS.REPORTS_REVIEW },
    body: z.object({ comment: z.string().min(1) }),
  },
  async ({ user, body }) => ({ approvedBy: user.id, comment: body.comment }),
);

describe("withApi: authentication", () => {
  const me = withApi({ access: "authenticated" }, async ({ user }) => ({ id: user.id }));

  it("returns 401 with the standard error shape when there is no session", async () => {
    const res = await me(makeRequest("/api/me"), noParams);
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({
      error: { code: "UNAUTHENTICATED", message: "You must be signed in" },
    });
  });

  it("returns 401 for a cookie signed with a different secret", async () => {
    const user = await createUser(ROLES.ADMIN);
    const forged = await sessionCookie(user, {
      secret: "an-attacker-secret-that-is-32-chars-long",
    });
    const res = await me(makeRequest("/api/me", { cookie: forged }), noParams);
    expect(res.status).toBe(401);
  });

  it("returns 401 when the user was deleted or deactivated after signing in", async () => {
    const { user, cookie } = await cookieFor(ROLES.GM);
    await User.updateOne({ _id: user.id }, { active: false });
    expect((await me(makeRequest("/api/me", { cookie }), noParams)).status).toBe(401);

    await User.deleteOne({ _id: user.id });
    expect((await me(makeRequest("/api/me", { cookie }), noParams)).status).toBe(401);
  });

  it("returns { data } with a no-store header for a valid session", async () => {
    const { user, cookie } = await cookieFor(ROLES.SCOUT);
    const res = await me(makeRequest("/api/me", { cookie }), noParams);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(await res.json()).toEqual({ data: { id: user.id } });
  });

  it("accepts the Secure-prefixed cookie on https requests", async () => {
    const user = await createUser(ROLES.SCOUT);
    const cookie = await sessionCookie(user, { secure: true });
    const req = makeRequest("/api/me", { cookie, headers: { "x-forwarded-proto": "https" } });
    expect((await me(req, noParams)).status).toBe(200);
  });

  it("lets public routes through without a session", async () => {
    const health = withApi({ access: "public" }, async ({ user }) => ({ signedIn: user !== null }));
    const res = await health(makeRequest("/api/health"), noParams);
    expect(await res.json()).toEqual({ data: { signedIn: false } });
  });
});

describe("withApi: authorization", () => {
  const post = (cookie: string) =>
    approveReport(
      makeRequest("/api/reports/1/approve", {
        method: "POST",
        cookie,
        body: { comment: "Strong" },
      }),
      noParams,
    );

  it("a scout cannot approve a report (403)", async () => {
    const { cookie } = await cookieFor(ROLES.SCOUT);
    const res = await post(cookie);
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({
      error: { code: "FORBIDDEN", message: "You don't have permission to do that" },
    });
  });

  it.each([ROLES.ANALYST, ROLES.COACH])("a %s cannot approve a report (403)", async (role) => {
    const { cookie } = await cookieFor(role);
    expect((await post(cookie)).status).toBe(403);
  });

  it.each([ROLES.GM, ROLES.ADMIN])("a %s can approve a report", async (role) => {
    const { user, cookie } = await cookieFor(role);
    const res = await post(cookie);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ data: { approvedBy: user.id, comment: "Strong" } });
  });

  it("uses the role in the database, not the one in the cookie", async () => {
    // Signed in as GM, then demoted to scout by an admin: access is gone immediately.
    const { user, cookie } = await cookieFor(ROLES.GM);
    await User.updateOne({ _id: user.id }, { role: ROLES.SCOUT });
    expect((await post(cookie)).status).toBe(403);
  });

  it("checks permission before validating the body (no info leak to unauthorized callers)", async () => {
    const { cookie } = await cookieFor(ROLES.SCOUT);
    const res = await approveReport(
      makeRequest("/api/x", { method: "POST", cookie, body: { wrong: true } }),
      noParams,
    );
    expect(res.status).toBe(403);
  });
});

describe("withApi: validation", () => {
  it("returns 400 VALIDATION_ERROR with field errors for an invalid body", async () => {
    const { cookie } = await cookieFor(ROLES.GM);
    const res = await approveReport(
      makeRequest("/api/x", { method: "POST", cookie, body: { comment: "" } }),
      noParams,
    );
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.code).toBe("VALIDATION_ERROR");
    expect(body.error.details.fieldErrors.comment).toBeDefined();
  });

  it("returns 400 BAD_REQUEST for malformed JSON", async () => {
    const { cookie } = await cookieFor(ROLES.GM);
    const res = await approveReport(
      makeRequest("/api/x", { method: "POST", cookie, body: "{not json" }),
      noParams,
    );
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe("BAD_REQUEST");
  });

  it("validates and coerces query and route params", async () => {
    const route = withApi(
      {
        access: "authenticated",
        query: z.object({ page: z.coerce.number().int().min(1) }),
        params: z.object({ id: z.string().regex(/^[a-f0-9]{24}$/) }),
      },
      async ({ query, params }) => ({ page: query.page, id: params.id }),
    );
    const { cookie } = await cookieFor(ROLES.SCOUT);
    const id = "a".repeat(24);

    const ok = await route(makeRequest("/api/x?page=2", { cookie }), {
      params: Promise.resolve({ id }),
    });
    expect(await ok.json()).toEqual({ data: { page: 2, id } });

    const badQuery = await route(makeRequest("/api/x?page=0", { cookie }), {
      params: Promise.resolve({ id }),
    });
    expect(badQuery.status).toBe(400);

    const badParam = await route(makeRequest("/api/x?page=1", { cookie }), {
      params: Promise.resolve({ id: "nope" }),
    });
    expect(badParam.status).toBe(400);
  });
});

describe("withApi: errors", () => {
  it("hides unexpected error details behind a generic 500", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const route = withApi({ access: "public" }, async () => {
      throw new Error("connection string mongodb://admin:hunter2@db leaked");
    });
    const res = await route(makeRequest("/api/x"), noParams);
    expect(res.status).toBe(500);
    const text = await res.text();
    expect(text).not.toContain("hunter2");
    expect(JSON.parse(text)).toEqual({
      error: { code: "INTERNAL_ERROR", message: "Something went wrong. Please try again." },
    });
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });

  it("reports unexpected errors to error tracking with the route and user, not PII", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const boom = new Error("boom");
    const route = withApi({ access: "authenticated" }, async () => {
      throw boom;
    });
    const { user, cookie } = await cookieFor(ROLES.SCOUT);
    const res = await route(
      makeRequest("/api/reports/64b7f0c2a1b2c3d4e5f60718/approve", { cookie }),
      noParams,
    );
    expect(res.status).toBe(500);
    expect(sentry.captureException).toHaveBeenCalledWith(boom);
    expect(sentry.setTag).toHaveBeenCalledWith("api.route", "/api/reports/:id/approve");
    expect(sentry.setTag).toHaveBeenCalledWith("user.role", ROLES.SCOUT);
    expect(sentry.setUser).toHaveBeenCalledWith({ id: user.id });
    vi.mocked(console.error).mockRestore();
  });

  it("does not report expected failures (4xx)", async () => {
    const route = withApi({ access: { permission: PERMISSIONS.REPORTS_REVIEW } }, async () => ({
      ok: true,
    }));
    const { cookie } = await cookieFor(ROLES.SCOUT);
    expect((await route(makeRequest("/api/x", { cookie }), noParams)).status).toBe(403);
    expect((await route(makeRequest("/api/x"), noParams)).status).toBe(401);
    expect(sentry.captureException).not.toHaveBeenCalled();
  });

  it("maps MongoDB duplicate keys to 409 CONFLICT", async () => {
    const route = withApi({ access: "public", rateLimit: false }, async () => {
      const doc = { email: "dup@test.dev", name: "Dup", role: ROLES.SCOUT, passwordHash: "x" };
      await User.create(doc);
      await User.create(doc);
    });
    const res = await route(makeRequest("/api/x", { method: "POST" }), noParams);
    expect(res.status).toBe(409);
    expect((await res.json()).error.code).toBe("CONFLICT");
  });

  it("lets handlers choose a status with json()", async () => {
    const route = withApi({ access: "public", rateLimit: false }, async () =>
      json({ id: "1" }, { status: 201 }),
    );
    const res = await route(makeRequest("/api/x", { method: "POST" }), noParams);
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ data: { id: "1" } });
  });
});

describe("withApi: rate limiting", () => {
  it("rate-limits writes per user by default and sends Retry-After", async () => {
    const route = withApi({ access: "authenticated" }, async () => ({ ok: true }));
    const { cookie } = await cookieFor(ROLES.SCOUT);
    const call = () => route(makeRequest("/api/x", { method: "POST", cookie }), noParams);

    for (let i = 0; i < RATE_LIMITS.write.limit; i++) {
      expect((await call()).status).toBe(200);
    }
    const limited = await call();
    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).toMatch(/^\d+$/);
    expect((await limited.json()).error.code).toBe("RATE_LIMITED");

    // A different user has their own budget.
    const other = await cookieFor(ROLES.SCOUT);
    expect(
      (await route(makeRequest("/api/x", { method: "POST", cookie: other.cookie }), noParams))
        .status,
    ).toBe(200);
  });

  it("does not rate-limit reads by default", async () => {
    const route = withApi({ access: "public" }, async () => ({ ok: true }));
    for (let i = 0; i < RATE_LIMITS.write.limit + 5; i++) {
      expect((await route(makeRequest("/api/x"), noParams)).status).toBe(200);
    }
  });
});
