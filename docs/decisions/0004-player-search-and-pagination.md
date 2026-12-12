# 0004: Player search, filtering and pagination

- Status: Accepted
- Date: 2026-12-11

## Context

The players list needs text search, several filters, sortable columns and pagination, and
the ⌘K palette needs fast name lookup across both sports. Filtered views should be shareable
and survive the back button.

## Decision

- **The URL is the state.** `/players?q=&pos=&class=&round=&minGrade=&sort=&dir=&page=` is
  read by a server component, which queries MongoDB directly. A client component only
  rewrites the URL, inside a React transition (the current table dims while the next page
  renders). Parsing is lenient for pages (bad params are ignored) and strict for the API
  (`GET /api/players` answers 400).
- **One query function** (`listPlayers`) serves the page and the API, so behaviour is tested
  once.
- **Prefix search on stored tokens.** Each player stores lowercase, accent-free tokens from
  their name and school (`searchTokens`, multikey index). A query becomes anchored regexes
  (`^dav`, `^smi`) that must all match. Anchored regexes use the index; an integration test
  asserts `IXSCAN` and no `COLLSCAN` via `explain()`. User input is reduced to letters and
  digits before building regexes, so it can't inject patterns.
  - Not MongoDB `$text`: it matches whole words only, so "dav" wouldn't find "Davis".
  - Not Atlas Search: better relevance, but it's Atlas-only and can't run in local tests.
- **Offset pagination** (25 per page, `$skip/$limit`) with `_id` as the final sort key so
  pages never overlap. Stale page numbers are clamped to the last page.
- **Missing values sort last** in both directions (players who skipped a drill, or are
  projected undrafted), using a computed `_missing` field in an aggregation.

## Consequences

- Offset pagination costs grow with page depth and can shift if data changes between
  requests. At ~150 players (or a few thousand) this is irrelevant. Past that, switch to
  cursor ("keyset") pagination on the sort key + `_id`.
- The `_missing` sort is computed per query, so the sort itself can't use an index. The
  `$match` stage still does, and the matched set is small. At scale, store a precomputed
  sort key instead.
- Search is prefix-only with no typo tolerance. Fine for names; Atlas Search would be the
  upgrade path.
