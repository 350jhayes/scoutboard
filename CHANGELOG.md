# Changelog

All notable changes to this project are documented here. Format based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

## [1.2.0] - Phase 6b: Live board collaboration

### Added

- Live big boards (Ably). The board header shows "Live" and who else has the board open.
- When someone saves, every other open copy loads the new order as soon as it's idle (never
  mid-drag, mid-save or with a dialog open).
  - The changed rows are highlighted.
  - A polite live region says what happened, e.g. "Sam Ortiz moved Eli Ruiz to #2".
  - Renames refresh the page header. Deleting a board shows a banner and stops editing.
- `GET /api/realtime/token`: short-lived Ably tokens bound to the signed-in user, which can
  only listen and join presence on board channels. Only the server publishes.
- Events carry only the board id, version and who changed it. Pages re-fetch the board
  through the API, so access rules still apply.
- Off without `ABLY_API_KEY`: nothing connects and the library is never downloaded.
- ADR 0010, and a two-browser E2E test that runs when `E2E_ABLY_API_KEY` is set.

## [1.1.0] - Phase 6a: AI scouting summaries

### Added

- AI briefing on the player profile (Reports tab). Claude Opus 5.5 combines the player's
  approved reports into a verdict, strengths, concerns and scout disagreements, returned as
  schema-validated JSON and labelled as AI-generated.
- Summaries are cached by the exact reports, versions, prompt and model they came from.
  They're regenerated only when those change, and survive the nightly demo reset.
- Spending guards: 10 generate requests per user per hour, 25 model calls per day
  site-wide, and the feature is hidden without `ANTHROPIC_API_KEY`.
- New `ai:summarize` permission (every role), a `SERVICE_UNAVAILABLE` (503) error code
  for temporary AI failures, and ADR 0009.

### Fixed

- Report links on the player profile's Reports tab now start their accessible name with
  their visible text (the status), so voice-control users can activate them by saying what
  they see (axe `label-content-name-mismatch`).

## [1.0.0] - Phase 5: Launch

### Added

- Nightly demo reset: a scheduled GitHub Actions workflow (08:00 UTC, also runnable by
  hand) reseeds the live demo from the `DEMO_MONGODB_URI` secret. The sign-in page says the
  demo resets nightly.
- Error tracking with Sentry (server, edge and browser; 10% tracing; no session replay). It
  is off unless `NEXT_PUBLIC_SENTRY_DSN` is set.
  - The API reports only unexpected 500s, tagged with the route pattern and the user's id
    and role.
  - Request bodies, cookies, headers and personal fields are stripped before sending.
  - Source maps upload only when `SENTRY_AUTH_TOKEN` is set.
- Lighthouse budget: `pnpm lighthouse` audits five key pages against the production build
  and fails below 90 for performance or accessibility. It runs as a CI job with HTML reports
  as artifacts.
- `pnpm screenshots` captures the README screenshots and demo GIF from the seeded demo.
- ADR 0008 (demo operations). Final README with screenshots, demo GIF, Lighthouse scores
  and architecture diagram.

### Changed

- `pnpm seed` refuses to touch a non-local database unless `DEMO_MODE=true`.
- The command palette shows "Searching…" until results arrive, instead of briefly showing
  "No results." while a search was still waiting to run.
- `pnpm test:e2e` runs only the E2E projects (Lighthouse and screenshots have their own
  scripts).

## [0.4.0] - Phase 4: Big boards and watchlists

### Added

- Big boards: drag-and-drop ranked lists of one sport's prospects with named tier
  dividers. Rows reorder with mouse, touch or keyboard (with screen-reader announcements),
  plus Move up/down buttons. Tiers can be added, renamed inline, moved and removed.
- Each board row shows rank, grade, approved-report count and how far the board's rank
  is from the consensus grade order (▲/▼).
- Autosave with optimistic concurrency: every change saves the whole order with the version
  it was based on. A stale save gets a 409, and the board rolls back and offers a reload.
- Any GM, analyst or admin can edit any board. Only the owner, or the new admin-only
  `boards:manage` permission, can delete one. Scouts and coaches see boards read-only.
- Watchlists:
  - a default list per user, behind a Watch button on every player profile, plus any number
    of named lists
  - lists are private, or shared read-only with all staff
  - adds are atomic and idempotent
- Watchlist pages show each player's grade, projected round and latest visible report.
- Boards and watchlists API: `/api/boards` (list/search, create), `/api/boards/:id` (read,
  save order, rename, delete), `/api/watchlists`, `/api/watchlists/:id` and
  `/api/watchlists/:id/players`.
- Pages: `/boards`, `/boards/:id`, `/watchlists` and `/watchlists/:id`, each with a
  loading skeleton, an empty state and a 404 page.
- Big Boards and Watchlists in the left nav, a "Your watchlist" card on the dashboard, and
  board search in the ⌘K palette.
- Seed: 4 boards (2 NFL, 2 NBA) with tiers, a default watchlist for each demo user, and
  shared and private named lists.
- ADR 0007 (board ordering, autosave and concurrency).
- Live demo on Vercel (production deploys from `main`, data on MongoDB Atlas), linked from
  the README.

### Changed

- Added dependencies: `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities`.
- `errorMessage()` is now shared from the API client.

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
