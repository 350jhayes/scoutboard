import type { NextRequest } from "next/server";
import mongoose from "mongoose";
import { z, type ZodType } from "zod";
import { ApiError, errorResponse, type ApiSuccessBody } from "@/lib/api/errors";
import {
  RATE_LIMITS,
  checkRateLimit,
  clientIp,
  type RateLimitPolicyName,
} from "@/lib/api/rate-limit";
import { can, type Permission } from "@/lib/auth/roles";
import { readSessionClaims } from "@/lib/auth/token";
import { resolveActiveUser, type SessionUser } from "@/lib/auth/users";
import { reportApiError } from "@/lib/observability";

/**
 * withApi: the one wrapper every route in src/app/api uses (Auth.js's own handler is the
 * documented exception). In order, it:
 *   1. authenticates the session cookie and loads the user's *current* role from the DB
 *   2. checks the required permission
 *   3. rate-limits mutating requests (POST/PUT/PATCH/DELETE) by default
 *   4. validates params, query and JSON body with Zod
 *   5. runs the handler inside try/catch and maps every failure to one JSON error shape
 */

export type Access = "public" | "authenticated" | { permission: Permission };

type Schema = ZodType | undefined;
type Infer<S extends Schema> = S extends ZodType ? z.output<S> : undefined;

export type ApiContext<A extends Access, B, Q, P> = {
  req: NextRequest;
  user: A extends "public" ? SessionUser | null : SessionUser;
  body: B;
  query: Q;
  params: P;
};

export type ApiOptions<A extends Access, B extends Schema, Q extends Schema, P extends Schema> = {
  /** Required: every route states who may call it. */
  access: A;
  body?: B;
  query?: Q;
  params?: P;
  /** Defaults to "write" for mutating methods and off for reads. `false` disables it. */
  rateLimit?: RateLimitPolicyName | false;
};

export type RouteContext = { params: Promise<Record<string, string | string[] | undefined>> };

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/**
 * Marks handlers built by withApi, with their declared access. tests/integration/
 * api-routes.test.ts imports every route module and fails if any handler lacks it.
 */
export const WITH_API = Symbol.for("scoutboard.withApi");
export type ApiHandler = ((req: NextRequest, ctx: RouteContext) => Promise<Response>) & {
  [WITH_API]: Access;
};

/** Return from a handler to choose a status code (e.g. 201) while keeping the { data } shape. */
export function json<T>(data: T, init: ResponseInit = {}): Response {
  const body: ApiSuccessBody<T> = { data };
  return Response.json(body, init);
}

function validate<S extends Schema>(
  schema: S | undefined,
  input: unknown,
  where: string,
): Infer<S> {
  if (!schema) return undefined as Infer<S>;
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new ApiError("VALIDATION_ERROR", `Invalid ${where}`, {
      details: z.flattenError(result.error),
    });
  }
  return result.data as Infer<S>;
}

async function readJson(req: NextRequest): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new ApiError("BAD_REQUEST", "Request body must be valid JSON");
  }
}

function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  if (error instanceof mongoose.Error.ValidationError) {
    const fieldErrors = Object.fromEntries(
      Object.entries(error.errors).map(([path, e]) => [path, [e.message]]),
    );
    return new ApiError("VALIDATION_ERROR", "Invalid data", { details: { fieldErrors } });
  }
  if (error instanceof mongoose.Error.VersionError) {
    // Optimistic concurrency: someone saved the document after we loaded it.
    return new ApiError(
      "CONFLICT",
      "This record changed while you were editing. Reload and try again.",
    );
  }
  if (error instanceof mongoose.Error.CastError) {
    return new ApiError("BAD_REQUEST", `Invalid value for ${error.path}`);
  }
  if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) {
    return new ApiError("CONFLICT", "A record with these values already exists");
  }
  // Unknown failure: log the real error server-side, never leak it to the client.
  // (withApi also reports it to error tracking.)
  console.error("[api] unhandled error", error);
  return new ApiError("INTERNAL_ERROR", "Something went wrong. Please try again.");
}

export function withApi<
  A extends Access,
  B extends Schema = undefined,
  Q extends Schema = undefined,
  P extends Schema = undefined,
>(
  options: ApiOptions<A, B, Q, P>,
  handler: (ctx: ApiContext<A, Infer<B>, Infer<Q>, Infer<P>>) => Promise<unknown>,
): ApiHandler {
  const route = async (req: NextRequest, routeCtx: RouteContext): Promise<Response> => {
    let user: SessionUser | null = null;
    try {
      // 1. Authentication
      if (options.access !== "public") {
        const claims = await readSessionClaims(req);
        user = claims ? await resolveActiveUser(claims.id) : null;
        if (!user) throw new ApiError("UNAUTHENTICATED", "You must be signed in");
      }

      // 2. Authorization
      if (typeof options.access === "object" && !can(user?.role, options.access.permission)) {
        throw new ApiError("FORBIDDEN", "You don't have permission to do that");
      }

      // 3. Rate limiting
      const policy = options.rateLimit ?? (MUTATING_METHODS.has(req.method) ? "write" : false);
      if (policy) {
        const identifier = user ? `user:${user.id}` : `ip:${clientIp(req.headers)}`;
        const result = await checkRateLimit(policy, identifier, RATE_LIMITS[policy]);
        if (!result.allowed) {
          throw new ApiError("RATE_LIMITED", "Too many requests. Please slow down.", {
            headers: { "Retry-After": String(result.retryAfterSeconds) },
          });
        }
      }

      // 4. Validation
      const params = validate(options.params, await routeCtx.params, "route parameters");
      const query = validate(
        options.query,
        Object.fromEntries(req.nextUrl.searchParams),
        "query parameters",
      );
      const body = options.body
        ? validate(options.body, await readJson(req), "request body")
        : (undefined as Infer<B>);

      // 5. Handler
      const result = await handler({
        req,
        user: user as ApiContext<A, Infer<B>, Infer<Q>, Infer<P>>["user"],
        body,
        query,
        params,
      });
      const response = result instanceof Response ? result : json(result);
      if (user) response.headers.set("Cache-Control", "private, no-store");
      return response;
    } catch (error) {
      const apiError = toApiError(error);
      // Expected failures (4xx) are the API working as designed; only bugs are reported.
      if (apiError.code === "INTERNAL_ERROR") {
        reportApiError(error, {
          method: req.method,
          pathname: req.nextUrl.pathname,
          user: user && { id: user.id, role: user.role },
        });
      }
      return errorResponse(apiError);
    }
  };
  return Object.assign(route, { [WITH_API]: options.access });
}
