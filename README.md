# ScoutBoard

[![CI](https://github.com/350jhayes/scoutboard/actions/workflows/ci.yml/badge.svg)](https://github.com/350jhayes/scoutboard/actions/workflows/ci.yml)

**A draft war room for NFL and NBA front offices: scouts, analysts, coaches and GMs evaluate
players, write graded scouting reports and build big boards in one fast, keyboard-friendly app.**

> 🚧 Under active development. See the [roadmap](#roadmap) and [CHANGELOG](CHANGELOG.md).

## Live demo

**[scoutboard-three.vercel.app](https://scoutboard-three.vercel.app)**: one-click demo logins for
every role are on the sign-in page. You can also sign in with `demo-<role>@scoutboard.dev` / `scoutboard-demo`
(roles: `gm`, `scout`, `analyst`, `coach`, `admin`). All data is synthetic: names, schools, colors and stats are generated.

<!-- Screenshots / GIF: Phase 5 -->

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
- **Demo mode** with one-click logins per role

## Tech stack

| Area         | Choice                                                 |
| ------------ | ------------------------------------------------------ |
| Framework    | Next.js 16 (App Router), React 19, TypeScript (strict) |
| Data         | MongoDB Atlas + Mongoose                               |
| Auth         | Auth.js v5 (credentials + JWT sessions)                |
| UI           | Tailwind CSS v4 design tokens, cmdk, Recharts, dnd-kit |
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
```

## Run it locally

Requires Node 22+ and pnpm.

```bash
pnpm install
cp .env.example .env.local        # then set AUTH_SECRET: openssl rand -base64 32
pnpm db:local                     # terminal 1: local MongoDB (replica set), seeded with demo data
pnpm dev                          # terminal 2: http://localhost:3000
```

To use MongoDB Atlas instead, put your connection string in `MONGODB_URI` and run `pnpm seed`.

## Testing

```bash
pnpm check          # lint + typecheck + unit & integration tests
pnpm test:coverage  # with coverage report (coverage/index.html)
pnpm test:e2e       # Playwright: builds the app, starts a seeded DB, runs browser tests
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

## Project docs

- [CLAUDE.md](CLAUDE.md): rules and conventions for this codebase
- [docs/decisions](docs/decisions): architecture decision records
- [CHANGELOG.md](CHANGELOG.md)

## Roadmap

1. ✅ Foundation: auth, roles, API wrapper, design system, CI
2. ✅ Players: database, search and filters, profile pages
3. ✅ Scouting reports: graded reports with an approval workflow and audit log
4. ✅ Big boards and watchlists: drag-and-drop rankings with tiers, personal and shared lists
5. Polish and launch: nightly demo reset, Sentry, Lighthouse, screenshots
