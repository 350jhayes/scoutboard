# 0008: Running the public demo: nightly reset, error tracking and performance budgets

- Status: Accepted
- Date: 2026-12-13

## Context

ScoutBoard is live as a public demo with one-click logins, so anyone can approve reports,
reorder boards and delete watchlists. The demo needs to look the same for the next visitor,
we need to know when it breaks, and it should stay fast and accessible as features are added.
All of this has to run on free tiers with no servers to look after.

## Decision

- **Nightly reset from GitHub Actions.**
  - A scheduled workflow (`.github/workflows/demo-reset.yml`, 08:00 UTC, also runnable by
    hand) runs the same `pnpm seed` used locally and in E2E. The seed is deterministic, so
    every reset restores exactly the same boards, reports and watchlists.
  - The connection string is a repository secret (`DEMO_MONGODB_URI`) and never appears in
    the code or the logs.
  - A safety guard (`src/lib/seed/guard.ts`) makes `pnpm seed` refuse any non-local database
    unless `DEMO_MODE=true`. A mistyped URI can't wipe a real database.
  - The sign-in page tells visitors the data resets nightly.
  - Rejected:
    - a Vercel cron route: it would be an HTTP endpoint that wipes the database, which is
      a debug-style route this project forbids
    - an Atlas trigger: it would live outside the repository and couldn't reuse the seed code
- **Error tracking with Sentry, privacy first.**
  - Sentry tracks errors on the server, the edge and in the browser, and traces 10% of
    requests. It is off unless `NEXT_PUBLIC_SENTRY_DSN` is set, so local runs, tests and CI
    send nothing. There is no session replay.
  - `withApi` reports only unexpected 500s. 4xx responses are the API working as designed
    and would only be noise.
  - Events are tagged with the route pattern (`/api/reports/:id/approve`, so events group
    by route), the HTTP method and the user's id and role.
  - `sendDefaultPii` is off, and `beforeSend` strips request bodies, cookies, headers, query
    strings and every user field except the id.
  - Source maps upload only when `SENTRY_AUTH_TOKEN` is set (on Vercel), and are then
    removed from the public build.
  - No ad-blocker tunnel: Sentry 11 deprecated `tunnelRoute`, and its replacement adds
    generated routes, which is more than a demo needs. Some ad blockers will drop browser
    events; server errors always arrive.
- **Lighthouse budget in CI.**
  - `pnpm lighthouse` audits five key pages (sign-in, dashboard, players, a player profile
    and a big board). It runs against the same production build and seeded database as E2E,
    signed in with the saved demo session, using the desktop preset.
  - It fails if performance or accessibility drops below 90. Best practices and SEO are
    recorded but not gated.
  - It is its own Playwright project, so it reuses E2E's server, sign-in setup and Chromium
    without a second harness.
  - HTML reports are uploaded as a CI artifact.

## Consequences

- Anything a visitor changes is gone by the next morning. That is the point, but it also
  means the demo can't show long-running history beyond what the seed creates.
- A scheduled workflow is disabled by GitHub after 60 days without repository activity, and
  that has to be re-enabled by hand.
- Lab scores on a CI runner vary from run to run, so the 90 threshold leaves headroom: local
  scores are 99–100.
- The big board's SEO score is 90 because Next.js streams metadata for slower dynamic pages
  into `<body>`, and Lighthouse only looks in `<head>`. Browsers handle this correctly, and
  Next sends blocking metadata to crawlers. Signed-in pages aren't reachable by search
  engines anyway, so this isn't worked around.
