## What

<!-- One or two sentences. Title follows Conventional Commits, e.g. "feat(players): add search filters". -->

## Why

## How to test

## Checklist

- [ ] `pnpm lint && pnpm typecheck && pnpm test` pass locally
- [ ] New API routes use `withApi` with an explicit `access`
- [ ] Permissions come from `src/lib/auth/roles.ts` (no role strings)
- [ ] Colors come from theme tokens; grades use `GradeChip` / `lib/grades`
- [ ] Lists have loading skeletons and empty states
- [ ] CHANGELOG.md updated (if user-facing)
