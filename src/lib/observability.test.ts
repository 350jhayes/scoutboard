import type { ErrorEvent } from "@sentry/nextjs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { routePattern, scrubEvent, sentryOptions, TRACES_SAMPLE_RATE } from "./observability";

afterEach(() => vi.unstubAllEnvs());

describe("sentryOptions", () => {
  it("is disabled without a DSN, so local runs and tests send nothing", () => {
    vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", "");
    expect(sentryOptions().enabled).toBe(false);
  });

  it("enables tracing at the sampled rate and never sends default PII", () => {
    vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", "https://key@o1.ingest.sentry.io/1");
    const options = sentryOptions();
    expect(options.enabled).toBe(true);
    expect(options.tracesSampleRate).toBe(TRACES_SAMPLE_RATE);
    expect(options.sendDefaultPii).toBe(false);
  });
});

describe("scrubEvent", () => {
  it("drops request bodies, cookies, headers, query strings and everything but the user id", () => {
    const event = scrubEvent({
      type: undefined,
      request: {
        url: "https://app/api/x",
        data: { password: "secret" },
        cookies: { "authjs.session-token": "t" },
        headers: { cookie: "t" },
        query_string: "email=a@b.c",
      },
      user: { id: "u1", email: "a@b.c", ip_address: "1.2.3.4" },
    } as ErrorEvent);
    expect(event.request).toEqual({ url: "https://app/api/x" });
    expect(event.user).toEqual({ id: "u1" });
  });

  it("drops a user without an id entirely", () => {
    expect(scrubEvent({ type: undefined, user: { email: "a@b.c" } } as ErrorEvent).user).toBe(
      undefined,
    );
  });
});

describe("routePattern", () => {
  it("replaces ObjectIds so events group by route", () => {
    expect(
      routePattern("/api/watchlists/64b7f0c2a1b2c3d4e5f60718/players/64B7F0C2A1B2C3D4E5F60719"),
    ).toBe("/api/watchlists/:id/players/:id");
    expect(routePattern("/api/players")).toBe("/api/players");
  });
});
