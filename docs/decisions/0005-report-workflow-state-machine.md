# 0005: Scouting report workflow as a pure state machine

- Status: Accepted
- Date: 2026-12-12

## Context

Scouting reports move through review: a scout writes a draft, submits it, and a GM approves
or rejects it with a comment; a rejected report can be revised and resubmitted. Only gm and
admin may review, nobody may review their own report, and a report must be complete before
it can be submitted. These rules are needed in three places: the API (enforcement), the
report page (which buttons to show) and the tests.

## Decision

- **One pure module** (`src/lib/reports/workflow.ts`) holds the rules as a table:

  ```
  draft ──submit──▶ pending ──approve──▶ approved
    ▲                  │
    └──revise── rejected ◀──reject──┘
  ```

  Each action lists the states it can start from, the state it moves to, the permission it
  needs and who may take it (`author`, or `reviewer` = anyone permitted except the author).
  `authorize()` checks permission → authorship → state; `decide()` adds the action's own
  requirements (complete content to submit, a 10+ character comment to reject).

- **No database access in the state machine.** It takes plain objects and returns
  `{ ok: true, to }` or `{ ok: false, reason }`, so it is unit-tested exhaustively (every role
  × action × state) in milliseconds.
- **The API's route permission comes from the same table.** `POST /api/reports/:id/approve`
  is built by `transitionRoute("approve")`, which reads `WORKFLOW.approve.permission`, so the
  route and the state machine can't disagree. `withApi` rejects a scout with 403 before the
  report is loaded; the workflow then catches the cases a role check can't (self-review,
  wrong state, not the author).
- **Denials map to HTTP codes in one place** (`decisionError`): no permission, not the author
  or self-review → 403; wrong state → 409; incomplete or missing comment → 400 with details.
- **The UI asks the same functions.** The report page shows the buttons
  `availableActions(user, report)` returns, and the editor shows `submitIssues()` live, so
  what the UI offers matches what the server accepts.
- **Visibility is a separate, equally small rule** (`visibility.ts`): drafts are private to
  their author; `reports:read:all` sees submitted reports; `reports:read:approved` sees
  approved ones. It's applied as a Mongo filter in every list and as a check on every read.
  A report you can't see is a 404, not a 403, so ids can't be probed.

## Consequences

- Adding a state or action (e.g. "withdraw" a pending report) is one row in the table, a
  route file and tests; there's no scattered `if (status === ...)` logic to hunt down.
- Two checks run for every transition (route permission, then workflow). That's deliberate
  defence in depth, and both are cheap.
- Approved is a final state: corrections mean a new report. That keeps approved grades
  (and the consensus built from them) immutable, which is what reviewers sign off on.
