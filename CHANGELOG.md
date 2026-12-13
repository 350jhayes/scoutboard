# Changelog

All notable changes to this project are documented here. Format based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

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
