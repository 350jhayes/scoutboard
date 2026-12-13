# 0006: Audit log, revision history and transactional writes

- Status: Accepted
- Date: 2026-12-12

## Context

Every report approval and rejection must be audit-logged. Reports also need a revision
history, and approvals change the player's consensus grade. If any of these writes could
succeed while another failed, we'd have approved reports with no audit trail, or a consensus
grade that doesn't match the approved reports.

## Decision

- **Three writes, one transaction.** `lib/reports/service.ts` saves the report, inserts a
  `ReportRevision` snapshot and inserts an `AuditLog` entry (and, on approval, recalculates
  the player's consensus) inside `mongoose.connection.transaction()`. Either all of them
  commit or none do. An integration test forces the audit insert to fail and proves the
  report is still pending, with no revision and an unchanged grade.
- **Transactions need a replica set**, so `pnpm db:local`, the test helper and E2E run
  MongoDB as a single-node replica set (Atlas always is one). Mongoose's `transaction()`
  retries on transient errors and resets the document between attempts.
- **Optimistic concurrency.** Reports carry a `version` (Mongoose `optimisticConcurrency`).
  Every write sends the version the client last saw; a stale one is a 409 ("reload to see the
  latest") instead of silently overwriting someone else's change, e.g. an edit racing a
  review in another tab.
- **The audit log is append-only.** The model refuses every update and delete operation.
  Each entry records the actor, their role _at the time_, the transition, the comment and the
  consensus grade before and after. Only the demo-data reset clears the collection, through
  the raw driver.
- **Revisions are full snapshots**, not diffs. The timeline computes "what changed" between
  consecutive snapshots when it's displayed (`describeChanges`), so the stored history stays
  simple and complete.
- **Consensus grade** = mean of the player's approved reports' overall grades; until a player
  has one, it falls back to a `baselineGrade` (the pre-report board grade). Each report's
  overall grade is the weighted average of its skill grades (weights in `reports/config.ts`),
  calculated in the model, never sent by the client.

## Consequences

- Audit entries are trustworthy for review history: they can't be edited through the app,
  and they can't be missing for an approval that happened.
- Snapshots use more storage than diffs. Reports are small (a few KB), so this is fine for
  years of use.
- A real compliance setup would also stream audit entries to write-once storage outside the
  database; that's out of scope for this project. An admin audit viewer is on the
  "later" list.
