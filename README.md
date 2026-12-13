# ScoutBoard

[![CI](https://github.com/350jhayes/scoutboard/actions/workflows/ci.yml/badge.svg)](https://github.com/350jhayes/scoutboard/actions/workflows/ci.yml)

**A draft war room for NFL and NBA front offices: scouts, analysts, coaches and GMs evaluate
players, write graded scouting reports and build big boards in one fast, keyboard-friendly app.**

> 🚧 Under active development. See the [roadmap](#roadmap) and [CHANGELOG](CHANGELOG.md).

## Live demo

_Coming after the deployment step._ One-click demo logins for every role are on the sign-in
page. You can also sign in with `demo-<role>@scoutboard.dev` / `scoutboard-demo`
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
- **Demo mode** with one-click logins per role
- _Coming next:_ scouting reports with an approval workflow, drag-and-drop big boards,
  watchlists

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
pnpm db:local                     # terminal 1: local MongoDB, seeded with demo users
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
- **Integration tests** run the real API wrapper against an in-memory MongoDB with real
  encrypted session cookies. They prove, for example, that a scout gets `403` when trying to
  approve a report, and that a demoted user loses access immediately.
- **Query tests** check filters, prefix search, sorting (missing values last), gap-free
  pagination, and use MongoDB `explain()` to prove searches hit an index.
- **Proxy tests** prove `/admin` and every app page are protected.
- **E2E tests** drive the real production build in Chromium: demo logins, role restrictions,
  the command palette, and automated WCAG checks (axe) at desktop and tablet widths.

CI runs all of this on every pull request.

## Project docs

- [CLAUDE.md](CLAUDE.md): rules and conventions for this codebase
- [docs/decisions](docs/decisions): architecture decision records
- [CHANGELOG.md](CHANGELOG.md)

## Roadmap

1. ✅ Foundation: auth, roles, API wrapper, design system, CI
2. ✅ Players: database, search and filters, profile pages
3. Scouting reports: graded reports with an approval workflow and audit log
4. Big boards and watchlists
5. Polish and launch: nightly demo reset, Sentry, Lighthouse, screenshots
