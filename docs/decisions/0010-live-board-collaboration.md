# 0010: Live board collaboration

- Status: Accepted
- Date: 2026-12-15

## Context

Big boards are team-wide: anyone with `boards:write` can edit any board, and optimistic
concurrency (ADR 0007) stops one person's save from silently overwriting another's. But
until now you only learned about someone else's change when your own save failed with a 409. In a draft room several people have the same board open, so they need to see who else
is there and to get each other's changes as they happen.

Vercel functions can't hold WebSocket connections, so the realtime part needs a hosted
service. We picked Ably over Pusher and Liveblocks:

- It has presence built in.
- It issues tokens with per-channel capabilities.
- Its free tier covers the demo.

## Decision

- **Presence and live updates after save, not live dragging.** A save is still one
  `PUT /api/boards/:id` with the version it was based on. Streaming drag positions would
  need a second source of truth and conflict-free merging, which costs far more than it
  adds for a board saved after every move.
- **Events carry no board data.** After a save commits, the route publishes
  `board.updated { boardId, version, change, by }` (or `board.deleted`) to
  `board:<id>`. Open pages then fetch the board through the normal API, so what anyone
  sees is still decided by `withApi` and the board access rules. A leaked or forged event
  can't reveal or change a board. Nothing is published on a 409, 403 or validation error.
- **Only the server publishes.** The Ably key lives in `src/lib/realtime/server.ts`.
  Browsers get short-lived tokens from `GET /api/realtime/token` (`withApi`,
  `boards:read`), bound to their user id (`clientId`). Tokens can only `subscribe` and
  join `presence` on `board:*` channels. Every board is visible to every role that can
  open boards, so one wildcard grant is enough.
- **Never move rows under someone.** A pure rule (`remoteAction` in
  `src/lib/boards/live.ts`) decides what happens to someone else's save:
  - ignore it if we already have that version, which is how our own save echoes back
  - defer it while we're dragging, saving or have a dialog open
  - otherwise apply it straight away

  If we saved on top of an older version, the server still answers 409 and the existing
  reload path runs.

- **Show and say what changed.** `diffRows` finds the smallest set of moved, added,
  removed and renamed rows: it keeps the longest run of rows still in their old order, so
  moving one player five spots counts as one move, not six. Those rows are highlighted for
  2.5 seconds. A polite live region says, for example, "Sam Ortiz moved Eli Ruiz to #2".
- **The connection sits above the board.** `LiveBoardProvider` wraps the page, so the
  board can remount after a reload or rename without dropping the connection. If the
  connection comes back without its history, the page compares versions with the server
  in case it missed saves.
- **Best effort, and off without a key.** Without `ABLY_API_KEY` nothing connects, the
  library is never downloaded (it's imported on demand), and boards work as before.
  A failed publish is reported to Sentry but never fails the save that already
  succeeded. Publishing times out after 3 seconds.

## Consequences

- Live boards depend on a third-party service. If Ably is down, boards still save and
  conflicts are still caught; you just stop seeing other people's changes until you
  reload.
- Presence names come from the browser (`presence.enter({ name })`). Ably binds the user
  id (`clientId`) to the token, but not the name, so a signed-in user could show a
  different display name in the presence list. All users are authenticated staff and
  names are display-only, never used for access, so we accepted this. The `by` name in
  change events comes from the server.
- Each remote save costs one extra `GET` per open copy of the board. That's fine for a
  war room of a few people.
- The two-browser E2E test (`e2e/live-boards.spec.ts`) needs a real Ably key
  (`E2E_ABLY_API_KEY`) and skips without one. Unit and integration tests cover the rules,
  the token route and publishing without the network.
