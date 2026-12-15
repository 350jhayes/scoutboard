# ScoutBoard: rules for working in this repo

Scouting and draft platform for NFL/NBA front offices. Portfolio project: quality, tests and
docs matter as much as features. **Cut scope before cutting quality.**

## Stack (pinned; check current stable versions before adding or upgrading anything)

Next.js 16 (App Router, Turbopack) · React 19 · TypeScript 6.0 strict (not 7.x: typescript-eslint
and eslint-config-next require <6.1) · MongoDB + Mongoose 9 · Auth.js v5 (`next-auth@5` beta,
Credentials + JWT sessions, no DB adapter) · Tailwind CSS v4 (tokens in `src/app/globals.css`) ·
TanStack Query 5 · Zod 4 + React Hook Form · Recharts (D3 only if Recharts can't) · dnd-kit ·
cmdk · Vitest 5 + mongodb-memory-server · Playwright + axe · Lighthouse · Vercel · Sentry ·
Anthropic SDK (`@anthropic-ai/sdk`, Claude API) · Ably (live boards). pnpm. Keep pnpm's minimum release age rule:
pick a version that satisfies it rather than adding `minimumReleaseAgeExclude` entries.

**Ask before adding any dependency not listed here.**

## Commands

```
pnpm db:local      # throwaway seeded MongoDB on :27017 (no Atlas needed)
pnpm dev           # app on :3000 (needs .env.local, see .env.example)
pnpm seed          # seed demo users into MONGODB_URI
pnpm check         # lint + typecheck + unit/integration tests
pnpm test:e2e      # Playwright (starts its own DB on :27019 and app on :3100)
pnpm lighthouse    # Lighthouse budget on key pages (same server as E2E)
pnpm screenshots   # README screenshots + demo GIF (GIF needs ffmpeg)
pnpm format        # prettier
```

Run lint, typecheck and tests, and fix failures, before finishing any task.

## Roles and permissions

Roles: admin, gm, scout, analyst, coach. **Defined only in `src/lib/auth/roles.ts`** with the
`ROLE_PERMISSIONS` map. Code checks permissions (`can(role, PERMISSIONS.X)`), never role names.
Role string literals anywhere else are a lint error. Only gm/admin have `reports:review`.

## Non-negotiables

1. **Every API route uses `withApi`** (`src/lib/api/handler.ts`, enforced by
   `tests/integration/api-routes.test.ts`), which does: session auth (the
   role is re-read from the DB), permission check, rate limiting (on by default for
   POST/PUT/PATCH/DELETE), Zod validation of params/query/body, try/catch and the one error shape
   `{ error: { code, message, details? } }`. Success is `{ data }`. Every route declares
   `access`. The only exception is Auth.js's own `/api/auth/[...nextauth]`, where sign-in is
   rate-limited inside `authorize()`.
2. **`src/proxy.ts` protects `/admin` and all app pages.** (Next 16 renamed `middleware.ts` to
   `proxy.ts`.) Access rules live in `src/lib/auth/access.ts`. Tested in `src/proxy.test.ts`.
   Pages re-check with `requireUser()` / `requirePermission()`. The proxy is never the only gate.
3. Loading and error state in forms and modals **always resets in `finally`**.
4. No debug or test routes in `src/app/api`.
5. Secrets only come from env, validated by Zod in `src/lib/env.ts` (startup via
   `src/instrumentation.ts`). Keep `.env.example` in sync.
6. Rate-limit auth and write routes (MongoDB-backed, `src/lib/api/rate-limit.ts`). Audit-log
   every report approval and rejection (Phase 3).

## Scouting reports (Phase 3)

- Skills, weights and text limits live only in `src/lib/reports/config.ts`.
- Workflow rules live only in `src/lib/reports/workflow.ts` (pure). The API, pages and tests
  call `authorize()` / `decide()` / `availableActions()`; never check `status` ad hoc.
  Transition routes are built with `transitionRoute(action)`.
- Visibility lives only in `src/lib/reports/visibility.ts`: drafts are author-only; hidden
  reports are 404s. Every report query takes the viewer and applies it.
- Writes go through `src/lib/reports/service.ts`: report + revision + audit entry (+
  consensus on approve) in **one transaction**, with optimistic concurrency (`version`, 409
  when stale). Local, test and E2E MongoDB are single-node replica sets for this.
- `AuditLog` is append-only (the model refuses updates and deletes).
- Overall and consensus grades are calculated server-side, never accepted from clients.

## Boards and watchlists (Phase 4)

- Limits and default tier names live only in `src/lib/boards/config.ts`.
- A board is ONE ordered `rows` array of player and tier rows. Rank and tier are derived
  (`src/lib/boards/rows.ts`, pure), never stored. Saves replace the whole order with the
  `version` seen (409 when stale). The client autosaves one request at a time and rolls back
  on failure.
- Access lives only in `src/lib/boards/access.ts`. Any `boards:write` role edits any board.
  Only the owner or `boards:manage` deletes. Others' private watchlists are 404s; shared
  ones are read-only (403).
- Watchlist adds and removes are atomic (`$push` with guards, `$pull`), with no versions.
  `ensureDefaultWatchlist()` is the only way a default list is created.
- dnd-kit's `DndContext` needs a stable `id` (SSR hydration). Keep keyboard dragging and
  the Move up/down buttons working; E2E covers both.

## AI summaries (Phase 6a)

- Model, limits and prompt version live only in `src/lib/ai/config.ts`. Prompt, output
  schema and cache key are pure (`src/lib/ai/summary.ts`, unit-tested).
- `src/lib/ai/client.ts` is the only module that calls the Claude API (server-only).
  Tests mock it; never let a test reach the real API.
- Summaries use **approved reports only** and are cached by `summarySourceKey`. Bump
  `promptVersion` when changing the prompt.
- Scout-written text is data, not instructions: keep the tag-stripping in the prompt
  builder, and render model output as plain text labelled "AI".
- Temporary AI failures (busy, refused, incomplete) are 503 `SERVICE_UNAVAILABLE`, not 500.

## Live boards (Phase 6b)

- `src/lib/realtime/server.ts` is the only module with the Ably key (server-only): it signs
  browser tokens and publishes. Browsers only `subscribe` + `presence` on `board:*`; never
  give them `publish`. Channel names, event schemas and timings: `src/lib/realtime/events.ts`.
- Events carry ids, a version and who changed it, **never board content**. Clients re-fetch
  through the API. Board routes publish only after the save committed (not on 4xx).
- Publishing is best effort: catch, report with `reportBackgroundError`, never fail the save.
- When to apply a remote save, and how it's diffed and described, lives only in
  `src/lib/boards/live.ts` (pure). Never move rows while the user is dragging, saving or in
  a dialog.
- `LiveBoardProvider` sits above the keyed `BoardClient` so remounts keep the connection.
  The `ably` import stays dynamic, so pages without a key never download it.
- Everything is off without `ABLY_API_KEY`. Tests mock publishing; the two-browser E2E test
  runs only with `E2E_ABLY_API_KEY`.

## Operations (Phase 5)

- Error tracking lives in `src/lib/observability.ts` (Sentry; off without
  `NEXT_PUBLIC_SENTRY_DSN`). Only unexpected 500s are reported (`withApi` does it), never
  4xx. Events carry a user id and role only: never emails, names, bodies, cookies or headers.
- `pnpm seed` refuses non-local databases unless `DEMO_MODE=true` (`src/lib/seed/guard.ts`).
  The live demo is reseeded nightly by `.github/workflows/demo-reset.yml`, so keep the seed
  deterministic.
- `pnpm lighthouse` (CI-gated: performance and accessibility >= 90) and `pnpm screenshots`
  are their own Playwright projects (`e2e/*.audit.ts`, `e2e/*.capture.ts`), not part of
  `test:e2e`. Re-run `pnpm screenshots` when the UI changes visibly.

## Design rules: "War Room"

- Dark slate base, one accent (electric green). **All colors are tokens in `globals.css`.** The
  default Tailwind palette is disabled, and hex literals in components are a lint error.
- **One 1–10 grade scale** (red → amber → green): use `<GradeChip>` and `src/lib/grades.ts`
  (`gradeColorVar()` for charts) everywhere a grade appears.
- Barlow Condensed for headings (`font-display`, uppercase), Inter for body. Tabular figures on
  numeric values only (right-aligned `Td`, `dd`, `[data-numeric]`), not page-wide: Inter's
  tabular figures widen hyphens. Heights and lengths display in eighths (`6'3½"`).
- Dense: compact rows, sticky headers, sortable columns (`<DataTable>`), hover row actions.
- Every list gets a loading skeleton and an empty state. Motion is 150ms with no bounce.
- WCAG AA: visible focus rings (global `:focus-visible`), keyboard reachable, axe checks in E2E.
  Responsive to tablet width (820px).

## Conventions

- Server `page.tsx` by default; add a `*Client.tsx` beside it only for interactivity.
- UI primitives live in `src/components/ui/`, the shell in `src/components/layout/`.
- Models live in `src/models/` and use `ROLE_VALUES` etc. from the shared modules for enums.
- Sport-specific player data (positions, stat columns, measurements, draft rounds) lives only
  in `src/lib/players/config.ts`. Lists keep filters, sort and page in the URL
  (`filters.ts`); pages and APIs share query functions (`queries.ts`).
- Never import non-component values (constants, helpers) into a server component from a
  `"use client"` file: they arrive as client references. Put shared values in a plain module.
- Averaged grades (consensus, report overall) render with `precision={CONSENSUS_PRECISION}`;
  report skill grades are whole.
- Relative dates in client components use `formatAgo(iso, now)` with `now` passed from the
  server, so server and client render the same text.
- Synthetic data only: invented names and teams, no real players, logos or scraped stats.
- Tests: unit tests for pure logic, integration tests for API/auth with a real in-memory Mongo
  and real session cookies (`tests/helpers`), Playwright for user flows. E2E specs sign in via
  `loginAs()` (sessions saved by `e2e/auth.setup.ts`); only auth tests use the sign-in UI. API
  integration tests live in `tests/integration/`, never in `src/app/api`.
- Conventional commits, small and focused. One branch + PR per phase/feature. Update
  `CHANGELOG.md` each phase, and add an ADR in `docs/decisions/` for notable decisions.
