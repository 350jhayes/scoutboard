# 0001: One shared wrapper for every API route

- Status: Accepted
- Date: 2026-12-11

## Context

Every API route needs the same steps: check the session, check permissions, rate-limit writes,
validate input, catch errors and return a consistent error shape. Copying these into each route
means one forgotten check becomes a security hole, and error formats drift apart.

## Decision

All routes in `src/app/api` export handlers built with `withApi(options, handler)` from
`src/lib/api/handler.ts`. Options are declarative:

```ts
export const POST = withApi(
  { access: { permission: PERMISSIONS.REPORTS_REVIEW }, body: approveSchema },
  async ({ user, body }) => {
    /* business logic only */
  },
);
```

- `access` is **required** (`"public"`, `"authenticated"` or `{ permission }`), so a route can't
  silently skip authorization.
- Order: authenticate → authorize → rate limit → validate → run. Unauthorized callers learn
  nothing about the input format.
- The user's role is loaded from the database on every request, so demotions and
  deactivations take effect immediately rather than when the session cookie expires.
- Mutating methods are rate-limited by default. Opting out is explicit (`rateLimit: false`).
- Errors map to `{ error: { code, message, details? } }`. Unknown errors are logged server-side
  and returned as a generic 500, so internals never leak.

The one exception is `/api/auth/[...nextauth]`, which belongs to Auth.js. Sign-in rate limiting
happens inside its `authorize()` functions instead.

## Consequences

- Route files contain only business logic, and security behaviour is tested once
  (`handler.test.ts`) instead of per route.
- One DB read per authenticated request to load the user. That's cheap at this scale, and the
  freshness is worth it.
- Anything special a route needs has to be added to the wrapper as an option, which keeps
  behaviour consistent but means the wrapper has to stay small and well tested.
