# 0002: MongoDB with Mongoose

- Status: Accepted
- Date: 2026-12-11

## Context

ScoutBoard stores players for two sports with different measurements and stats, scouting
reports whose skill grades differ by sport and position, revision histories and ranked boards.
Much of this data is nested and varies in shape.

## Decision

Use MongoDB (Atlas free tier in production) with Mongoose for schemas, validation and indexes.

- Sport-specific stats and report grades fit naturally as embedded documents without dozens of
  nullable columns or join tables.
- Atlas has a free tier, works well with Vercel, and supports TTL indexes, which we use for
  rate-limit counters.
- Mongoose schemas give runtime validation and typed models, and they reuse the shared enums
  (`ROLE_VALUES`, etc.).
- Tests run against a real MongoDB via `mongodb-memory-server` instead of mocks.

## Consequences

- No database-level foreign keys: referential integrity (e.g. a report's player) is enforced in
  application code and tests.
- Multi-document changes that must be atomic (e.g. board reordering) need careful design:
  single-document updates where possible, transactions where not.
- Queries that serve lists need deliberate indexes, which we define per model and review per phase.
