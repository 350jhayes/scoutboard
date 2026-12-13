# Changelog

All notable changes to this project are documented here. Format based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added

- Live demo on Vercel (production deploys from `main`, data on MongoDB Atlas), linked from
  the README.

## [0.3.0] - Phase 3: Scouting reports

### Added

- Scouting reports with whole 1–10 grades on position-specific skills (defined once in
  `src/lib/reports/config.ts`, with weights), strengths, weaknesses, a summary and an
  optional player comparison. The overall grade is the weighted average, calculated by the
  model.
- Workflow: draft → pending → approved / rejected, and rejected → draft to revise. Only
  gm/admin review, nobody reviews their own report, rejections need a comment, and a report
  must be complete to submit. The rules live in one pure state machine
  (`src/lib/reports/workflow.ts`).
- Drafts are private to their author; coaches see approved reports only. Hidden reports are
  404s.
- Revision history with a snapshot per change and an append-only audit log for every
  submit, approve, reject and revise. Each change is written in one MongoDB transaction.
- Approvals recalculate the player's consensus grade (mean of approved reports, falling back
  to a new `baselineGrade`).
- Optimistic concurrency: stale edits and reviews get 409 instead of overwriting.
- Reports API: list, create, read, edit, history, search, and submit/approve/reject/revise.
- Pages: `/reports` (All, Mine and Review queue views, status filter, sorting, pagination),
  `/reports/:id` (grades, side-by-side comparison, review actions, timeline),
  `/reports/new` and `/reports/:id/edit` (live overall grade and submit checklist).
- Player profile Reports and History tabs; dashboard review queue, open reports and recently
  approved cards; report search in the ⌘K palette.
- UI: `GradePicker`, `Textarea`, `PlayerPickerDialog`, `ReportStatusBadge`, `ReportsTable`.
- Seed: 40 synthetic reports in every state with revisions and audit trail, plus two seeded
  staff scouts.
- A test that imports every API route and fails if a handler isn't built with `withApi`.
- ADRs 0005 (report workflow) and 0006 (audit log and transactions).

### Changed

- Local, test and E2E MongoDB run as single-node replica sets (needed for transactions).
- Seeded player grades now reflect approved reports.
- `GET /api/players/search` accepts an optional `sport`.

## [0.2.0] - Phase 2: Players

### Added

- Player model for NFL and NBA: positions, school with team colors, physical measurements
  and combine testing, stats by season, projected round and a consensus grade. Positions,
  stat columns and measurements are defined once in `src/lib/players/config.ts`.
- Model validation that positions and stats match the sport and position group.
- Players list (`/players`): prefix search on name and school, position/class/round/grade
  filters, server-side sorting on every column and pagination, all kept in the URL.
- Player profile (`/players/:id`): broadcast-style header with team color stripe, key
  measurements and overall grade; Stats, Reports and History tabs (tab kept in the URL);
  season stats table, measurements card and a Recharts trend chart (loaded on demand).
- `GET /api/players`, `GET /api/players/:id` and `GET /api/players/search`.
- ⌘K palette searches players across both sports (TanStack Query, debounced).
- Dashboard "Top prospects" card.
- Deterministic seed of 150 synthetic players (90 NFL, 60 NBA) with stable ids.
- UI: `Select`, `Pagination`; `DataTable` supports server-side sorting and per-column
  first sort direction; `GradeChip` supports fixed precision.
- ADR 0004 (search and pagination).

### Changed

- Heights and lengths display in eighths (6'3½", 9⅛") like scouting reports.
- Tabular figures apply to numeric cells and values only, not the whole page.
- E2E tests sign in once per role and reuse the session.

### Fixed

- User name no longer wraps in the top bar at tablet width.

## [0.1.0] - Phase 1: Foundation

### Added

- Next.js 16 + TypeScript (strict) project with ESLint, Prettier, Vitest and Playwright.
- Environment validation with Zod at startup (`src/lib/env.ts`) and `.env.example`.
- MongoDB connection with a cached Mongoose client, plus `User` and `RateLimit` models.
- Auth.js v5 with email/password sign-in (scrypt hashing) and one-click demo logins per role.
- Single roles/permissions map (`src/lib/auth/roles.ts`), enforced by lint.
- `withApi` wrapper for every API route: auth, permission, rate limiting, Zod validation and
  one JSON error shape. Plus `GET /api/me`.
- `proxy.ts` route protection for all app pages and `/admin`.
- MongoDB-backed rate limiting for sign-in and write requests.
- War Room design tokens and UI primitives: Button, Card, Badge, GradeChip, Tabs, Table,
  DataTable, Dialog, CommandPalette (⌘K), Skeleton, EmptyState, Input/FormField.
- App shell with collapsible left rail, NFL/NBA toggle, user menu and skip link.
- Dashboard, admin users table, and 403/404/500 pages.
- Demo user seed script and `pnpm db:local` throwaway database.
- GitHub Actions CI: format, lint, typecheck, tests with coverage, build, Playwright.
- README, CLAUDE.md and architecture decision records 0001–0003.
