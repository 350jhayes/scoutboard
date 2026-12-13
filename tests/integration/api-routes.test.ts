/**
 * Enforces non-negotiable #1: every API route handler is built with withApi and declares
 * its access. Auth.js's own catch-all route is the one documented exception.
 */
import { readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { WITH_API } from "@/lib/api/handler";

const API_DIR = join(process.cwd(), "src/app/api");
const EXCEPTIONS = new Set(["auth/[...nextauth]/route.ts"]);
const HTTP_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"];

function routeFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return routeFiles(path);
    return entry.name === "route.ts" ? [path] : [];
  });
}

const files = routeFiles(API_DIR)
  .map((path) => relative(API_DIR, path))
  .filter((path) => !EXCEPTIONS.has(path));

describe("API routes", () => {
  it("finds the route files", () => {
    expect(files.length).toBeGreaterThan(5);
  });

  it.each(files)("%s: every handler uses withApi", async (file) => {
    const mod = (await import(join(API_DIR, file))) as Record<string, unknown>;
    const handlers = HTTP_METHODS.filter((m) => m in mod);
    expect(handlers.length, "exports at least one HTTP handler").toBeGreaterThan(0);
    for (const method of handlers) {
      const handler = mod[method] as Record<symbol, unknown>;
      expect(handler[WITH_API], `${method} is wrapped in withApi`).toBeDefined();
    }
  });

  it("contains no debug or test routes", () => {
    expect(files.filter((f) => /(^|\/)(debug|test|dev)(\/|$)/.test(f))).toEqual([]);
  });
});
