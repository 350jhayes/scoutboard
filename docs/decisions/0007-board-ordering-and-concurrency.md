# 0007: Big board ordering, autosave and concurrency

- Status: Accepted
- Date: 2026-12-13

## Context

A big board is a ranked list of up to 150 prospects split into named tiers, reordered by
drag and drop. Several GMs and analysts can edit the same board. We need a storage shape
that keeps rank and tier consistent, saves that feel instant, and no silent overwrites when
two people drag at once. Watchlists are simpler: per-person sets of players, optionally
shared read-only with staff.

## Decision

- **One ordered list of rows.** A board stores `rows`: a single array mixing player rows and
  tier-divider rows, in display order, exactly what the user sees and drags. Rank and tier
  are **derived** from position (`lib/boards/rows.ts`, pure and unit-tested), never stored,
  so they can't disagree with the order on screen. Moving a divider re-tiers players
  without touching them.
- Alternatives rejected:
  - a `rank` number per player: every move rewrites many ranks, and ranks can go
    inconsistent
  - fractional ranks: needs rebalancing
  - a separate tiers array with boundaries: two sources of truth for one order
- **Whole-order saves.** `PUT /api/boards/:id` replaces the rows. Body:
  `{ version, rows }`. With at most 162 small rows, a whole save is a few KB, and the server
  can validate the board as a whole:
  - no duplicate players
  - player and tier limits
  - every player exists and plays the board's sport
- **Optimistic concurrency.** Boards carry a `version` (Mongoose `optimisticConcurrency`),
  the same pattern as reports. A save based on an old version is a 409, and the client rolls
  back to its last saved order and offers "Reload board". The board says who edited it last.
- **Autosave, one at a time.** The UI applies each change immediately and queues a save.
  Saves run one after another; changes made during a save are merged into the next one, so
  rapid drags never race each other or reuse an old version.
- **Team-wide editing, owner-only delete.** Any `boards:write` role edits any board. Only
  the owner, or the new admin-only `boards:manage` permission, deletes it. The rules live
  in `lib/boards/access.ts`.
- **Accessible drag and drop.** dnd-kit's keyboard sensor (Space to pick up, arrows to move,
  Space to drop) with screen-reader announcements. Each row also has Move up and Move down
  buttons for people who don't use drag at all.
- **Watchlists use atomic updates, not versions.**
  - Adding a player is one `$push`, guarded so that it only happens if the player isn't
    already there and the list has room. Removing is one `$pull`. Both are naturally safe
    under concurrency, and adds are idempotent.
  - Each user gets a default list (the profile's "Watch" button), created on first use by
    an upsert backed by a unique partial index, so two simultaneous first requests still
    make exactly one list.
  - Private lists are 404 to everyone else, admins included. Shared lists are read-only to
    others (403 on changes).

## Consequences

- A conflict costs the second editor their last move: they reload and redo it. On a board
  edited by a handful of people, that's rare and visible. Real-time collaboration (live
  cursors, CRDTs) is out of scope.
- Whole-order saves send more data than a "move X to Y" operation would. That's fine at
  this size, and it keeps the server's validation simple and complete.
- Player rows whose player was deleted are dropped when the board is read, so a removed
  player can't break a board.
