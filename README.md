# ScoutBoard

[![CI](https://github.com/350jhayes/scoutboard/actions/workflows/ci.yml/badge.svg)](https://github.com/350jhayes/scoutboard/actions/workflows/ci.yml)

**A draft war room for NFL and NBA front offices: scouts, analysts, coaches and GMs evaluate
players, write graded scouting reports and build big boards in one fast, keyboard-friendly app.**

## Live demo

**[scoutboard-three.vercel.app](https://scoutboard-three.vercel.app)**: one-click demo logins for
every role are on the sign-in page. Or sign in with the password `scoutboard-demo`:

| Role            | Email                         | Can                                                                 |
| --------------- | ----------------------------- | ------------------------------------------------------------------- |
| General Manager | `demo-gm@scoutboard.dev`      | write reports, **approve and reject** them, edit players and boards |
| Scout           | `demo-scout@scoutboard.dev`   | write and submit reports; view boards                               |
| Analyst         | `demo-analyst@scoutboard.dev` | write reports, edit players and boards                              |
| Coach           | `demo-coach@scoutboard.dev`   | view players, approved reports and boards                           |
| Admin           | `demo-admin@scoutboard.dev`   | everything, plus user management                                    |

Every role keeps its own watchlists.

All data is synthetic: names, schools, colors and stats are generated. The demo **resets
every night at 08:00 UTC**, so feel free to approve, reorder and delete.

![Finding a player with the command palette, then reordering a big board with the keyboard](docs/screenshots/demo.gif)

| Dashboard                                              | Big board                                                |
| ------------------------------------------------------ | -------------------------------------------------------- |
| ![Dashboard](docs/screenshots/dashboard.png)           | ![Big board](docs/screenshots/big-board.png)             |
| **Player profile**                                     | **Scouting report**                                      |
| ![Player profile](docs/screenshots/player-profile.png) | ![Scouting report](docs/screenshots/report.png)          |
| **Players**                                            | **Command palette**                                      |
| ![Players](docs/screenshots/players.png)               | ![Command palette](docs/screenshots/command-palette.png) |

## Features

- **Role-based access** for admin, GM, scout, analyst and coach, driven by one permissions map
- **Secure by default**: every API route goes through one wrapper (auth, permissions, rate
  limiting, validation, consistent errors). Page protection runs in the Next.js proxy.
- **War Room UI**: dark, dense, keyboard-first, with a ⌘K command palette, NFL/NBA toggle,
  sortable sticky tables and a single 1–10 grade color scale
- **Player database**: 150 synthetic NFL and NBA prospects with measurements, combine
  testing and season stats; indexed search, filters, sorting and pagination kept in the URL
- **Broadcast-style player profiles** with team colors, key measurements, a consensus grade
  and season trend charts
- **Scouting reports** graded 1–10 on position-specific skills, with strengths, weaknesses,
  a summary and a side-by-side player comparison. A live overall grade and a "ready to submit"
  checklist while writing.
- **Approval workflow**: draft → pending → approved / rejected (with a required reason) →
  revise and resubmit. Only GMs and admins approve, never their own reports. Every change is
  kept as a revision, every review is in an append-only audit log, and approvals update the
  player's consensus grade, all in one database transaction.
- **Big boards**: drag-and-drop ranked lists with named tiers (mouse, touch or keyboard),
  autosaved with conflict detection, showing where each board disagrees with the consensus
  grades
- **Watchlists**: a one-click Watch button on every profile, named lists, and lists shared
  read-only with the whole staff
- **Live boards**: see who else has a board open, and their moves appear on your screen as
  they save, highlighted and announced to screen readers
- **AI briefings**: Claude combines a player's approved reports into one briefing
  (verdict, strengths, concerns, where scouts disagree), cached and cost-capped
- **Demo mode** with one-click logins per role, reset nightly
- **Production-ready**: error tracking (Sentry, privacy-scrubbed), a Lighthouse budget in
  CI, and automated accessibility checks

## Tech stack

| Area         | Choice                                                 |
| ------------ | ------------------------------------------------------ |
| Framework    | Next.js 16 (App Router), React 19, TypeScript (strict) |
| Data         | MongoDB Atlas + Mongoose                               |
| Auth         | Auth.js v5 (credentials + JWT sessions)                |
| UI           | Tailwind CSS v4 design tokens, cmdk, Recharts, dnd-kit |
| AI           | Claude API (Anthropic TypeScript SDK)                  |
| Realtime     | Ably (presence + change events, token auth)            |
| Forms & data | React Hook Form + Zod, TanStack Query                  |
| Testing      | Vitest + mongodb-memory-server, Playwright + axe-core  |
| Ops          | GitHub Actions, Vercel, Sentry                         |

## Architecture

```mermaid
flowchart LR
  B[Browser] -->|page request| P[proxy.ts<br/>session + route rules]
  P -->|allowed| RSC[Server components<br/>requireUser / requirePermission]
  P -->|denied| R[Redirect: /sign-in or /forbidden]
  B -->|fetch /api/*| W[withApi wrapper<br/>auth → permission → rate limit → Zod → try/catch]
  W --> H[Route handler]
  H --> S[Report service<br/>workflow rules + one transaction:<br/>report · revision · audit · consensus]
  H --> BS[Board & watchlist services<br/>access rules · versioned saves · atomic adds]
  S --> DB
  BS --> DB
  RSC --> DB[(MongoDB)]
  H --> DB
  W --> RL[(Rate-limit counters<br/>MongoDB TTL)]
  AUTH[Auth.js<br/>/api/auth/*] --> DB
  ROLES[[roles.ts<br/>permissions map]] -.-> P & W & RSC
  W -.->|unexpected 500s| SEN[(Sentry)]
  RSC -.->|render errors| SEN
  GHA[GitHub Actions<br/>nightly 08:00 UTC] -->|pnpm seed| DB
```

Every page request passes the proxy and then re-checks access on the server. Every API
call goes through one wrapper. Business rules (permissions, report workflow, report
visibility, board access) live in small pure modules that the API, the pages and the tests
all share.

## Run it locally

Requires Node 22+ and pnpm.

```bash
pnpm install
cp .env.example .env.local        # then set AUTH_SECRET: openssl rand -base64 32
pnpm db:local                     # terminal 1: local MongoDB (replica set), seeded with demo data
pnpm dev                          # terminal 2: http://localhost:3000
```

To use MongoDB Atlas instead, put your connection string in `MONGODB_URI` and run `pnpm seed`.
Seeding replaces demo data, so it refuses any non-local database unless `DEMO_MODE=true`.

Optional: set `NEXT_PUBLIC_SENTRY_DSN` to turn on error tracking (see `.env.example`).

## Testing

```bash
pnpm check          # lint + typecheck + unit & integration tests
pnpm test:coverage  # with coverage report (coverage/index.html)
pnpm test:e2e       # Playwright: builds the app, starts a seeded DB, runs browser tests
pnpm lighthouse     # Lighthouse budget on key pages (fails below 90)
pnpm screenshots    # regenerates the README screenshots and GIF (GIF needs ffmpeg)
```

- **Unit tests** cover business rules: the permission matrix, grade scale, env validation,
  password hashing, URL filter parsing, formatting and the synthetic data generator (realistic
  ranges, deterministic output).
- **Unit tests** also cover the report workflow state machine (every role × action ×
  state), weighted and consensus grade math, visibility rules, revision diffs, and board
  row logic (moves, derived ranks and tiers, validation) and board/watchlist access rules.
- **Integration tests** run the real API routes against an in-memory MongoDB replica set
  with real encrypted session cookies. They prove that a scout gets `403` when trying to
  approve a report, that a GM can't approve their own, that drafts are invisible to everyone
  but the author, that stale edits get `409`, that every approval and rejection is audited,
  and that if the audit write fails the whole approval rolls back. Board tests prove scouts
  and coaches can't edit, that a stale save gets `409` without losing the newer order, that
  players from the other sport are rejected and that only owners and admins delete.
  Watchlist tests prove private lists are invisible even to admins and shared ones are
  read-only. Another test imports every API route and fails if any handler skips the
  `withApi` wrapper.
- **Query tests** check filters, prefix search, sorting (missing values last), gap-free
  pagination, and use MongoDB `explain()` to prove searches hit an index.
- **Proxy tests** prove `/admin` and every app page are protected.
- **E2E tests** drive the real production build in Chromium: demo logins, role restrictions,
  the command palette, the full report flow (scout writes and submits → GM approves → shown as
  approved; reject → revise → resubmit), keyboard drag and drop on a big board that
  persists after reload, tier editing, the conflict banner, watching a player, and automated
  WCAG checks (axe) at desktop and tablet widths.

CI runs all of this on every pull request.

### Lighthouse

Desktop preset, production build, signed in as the demo GM. CI fails below 90 for
performance or accessibility.

| Page           | Performance | Accessibility | Best practices | SEO |
| -------------- | ----------: | ------------: | -------------: | --: |
| Sign in        |         100 |           100 |            100 | 100 |
| Dashboard      |          99 |           100 |            100 | 100 |
| Players        |          99 |           100 |            100 | 100 |
| Player profile |          99 |           100 |            100 | 100 |
| Big board      |          99 |           100 |            100 |  90 |

The big board's SEO score is explained in [ADR 0008](docs/decisions/0008-demo-operations.md).

## Operations

- **Nightly reset**: [`demo-reset.yml`](.github/workflows/demo-reset.yml) reseeds the live
  demo at 08:00 UTC (or on demand from the Actions tab) using the `DEMO_MONGODB_URI`
  repository secret.
- **Error tracking**: Sentry on the server, edge and browser, with 10% tracing. API errors
  are reported only for unexpected 500s, tagged with the route and the user's id and role.
  Bodies, cookies, headers and personal fields are stripped first.
- **AI briefings**: off unless `ANTHROPIC_API_KEY` is set (server-only). Summaries are
  cached by the reports they came from; new ones are capped at 10 per user per hour and
  25 per day site-wide, with the Anthropic Console's spend limit as the hard ceiling. See
  [ADR 0009](docs/decisions/0009-ai-scouting-summaries.md).
- **Live boards**: off unless `ABLY_API_KEY` is set (server-only). Browsers get short-lived
  listen-only tokens from `/api/realtime/token`; only the server publishes. See
  [ADR 0010](docs/decisions/0010-live-board-collaboration.md).
- **Deploys**: Vercel builds every push to `main`. Pull requests get preview deploys.

## Project docs

- [CLAUDE.md](CLAUDE.md): rules and conventions for this codebase
- [docs/decisions](docs/decisions): architecture decision records
  1. [Shared API route wrapper](docs/decisions/0001-shared-api-route-wrapper.md)
  2. [MongoDB](docs/decisions/0002-mongodb.md)
  3. [Permissions](docs/decisions/0003-permissions.md)
  4. [Player search and pagination](docs/decisions/0004-player-search-and-pagination.md)
  5. [Report workflow state machine](docs/decisions/0005-report-workflow-state-machine.md)
  6. [Audit log and transactions](docs/decisions/0006-audit-log-and-transactions.md)
  7. [Board ordering and concurrency](docs/decisions/0007-board-ordering-and-concurrency.md)
  8. [Demo operations: reset, error tracking, performance budgets](docs/decisions/0008-demo-operations.md)
  9. [AI scouting summaries](docs/decisions/0009-ai-scouting-summaries.md)
  10. [Live board collaboration](docs/decisions/0010-live-board-collaboration.md)
- [CHANGELOG.md](CHANGELOG.md)

## Roadmap

1. ✅ Foundation: auth, roles, API wrapper, design system, CI
2. ✅ Players: database, search and filters, profile pages
3. ✅ Scouting reports: graded reports with an approval workflow and audit log
4. ✅ Big boards and watchlists: drag-and-drop rankings with tiers, personal and shared lists
5. ✅ Polish and launch: nightly demo reset, Sentry, Lighthouse budget, screenshots
6. ✅ AI and live collaboration: AI briefings from approved reports, live big boards
