import { describe, expect, it } from "vitest";
import { parseEnv } from "@/lib/env";

const valid = {
  MONGODB_URI: "mongodb+srv://user:pass@cluster.example.net/scoutboard",
  AUTH_SECRET: "x".repeat(32),
};

describe("parseEnv", () => {
  it("accepts a valid environment and applies defaults", () => {
    const env = parseEnv(valid);
    expect(env.DEMO_MODE).toBe(false);
    expect(env.NODE_ENV).toBe("development");
  });

  it("parses DEMO_MODE as a boolean", () => {
    expect(parseEnv({ ...valid, DEMO_MODE: "true" }).DEMO_MODE).toBe(true);
  });

  it("fails with a readable message listing every problem", () => {
    expect(() => parseEnv({})).toThrowError(
      /MONGODB_URI is required[\s\S]*AUTH_SECRET is required/,
    );
  });

  it("rejects a short AUTH_SECRET", () => {
    expect(() => parseEnv({ ...valid, AUTH_SECRET: "short" })).toThrowError(/at least 32/);
  });

  it("rejects a non-MongoDB URI", () => {
    expect(() => parseEnv({ ...valid, MONGODB_URI: "postgres://localhost/db" })).toThrowError(
      /mongodb:\/\//,
    );
  });

  it("rejects an invalid DEMO_MODE value", () => {
    expect(() => parseEnv({ ...valid, DEMO_MODE: "yes" })).toThrowError(/DEMO_MODE/);
  });
});
