# 0009: AI scouting summaries

- Status: Accepted
- Date: 2026-12-14

## Context

A player can have several approved reports from different scouts. A GM wants the gist:
what the scouts agree on, the concerns, and where they disagree. A language model can write
that briefing, but on a public demo it also brings three risks:

- cost, because anyone can press the button
- trust, because the model might invent things
- safety, because report text is user-written and could contain prompt injection

## Decision

- **One call, structured output.** `POST /api/players/:id/summary` sends the player's most
  recent approved reports (up to 12) to Claude Opus 5.5 in a single Messages API request.
  The answer must match a Zod schema (verdict, strengths, concerns, disagreements,
  confidence), which the SDK validates (`messages.parse` + `betaZodOutputFormat`). The UI
  never parses free text. No agent or tools are needed for a single summarization.
- **Approved reports only.** Every role that can open a player can read approved reports,
  so a summary can't reveal a draft, pending or rejected report to anyone.
- **Cached by exactly what it was made from.** The cache key is a hash of the prompt
  version, the model and each report's id and version (`summarySourceKey`). Any edit,
  approval or new report changes the key, so a stale summary is never shown. Unchanged
  reports reuse the summary. The nightly demo reset recreates identical reports, so the
  cache survives it. Cached summaries expire after 30 days (TTL index).
- **Spending guards, three layers:**
  1. 10 generate requests per user per hour (a `withApi` rate-limit policy)
  2. 25 model calls per site per day (only cache misses count)
  3. the Anthropic Console's monthly spend limit, as the hard ceiling outside the app
- **Off without a key.** With no `ANTHROPIC_API_KEY`, the feature is hidden.
- **Grounding and prompt injection.**
  - The system prompt limits the model to the given reports and treats their text as data.
  - Angle brackets are stripped from scout-written text, so it can't close or fake the
    `<report>` tags.
  - Output is rendered as plain text, never HTML, and labelled as AI-generated, with a
    reminder to check the reports.
- **Refusals and failures.**
  - Server-side refusal fallback (`fallbacks: "default"`) lets the API retry a declined
    request on a fallback model within the same call. The stored `model` records which
    model actually answered.
  - A final refusal, an incomplete answer, or a busy, rate-limited or unreachable API is a
    503 with a clear message. It's temporary and not our bug, so it isn't reported to
    Sentry.
  - Anything else (a bad key, a malformed request) is a real 500 and is reported.
- **One module talks to the API** (`src/lib/ai/client.ts`). Tests replace it, so
  integration and E2E tests never make network calls or spend money. E2E answers the
  generate request in the browser.

## Consequences

- Summaries cost money only on cache misses, about 3–5¢ each. A quiet month costs about $1.
  The worst case is capped by the daily limit and the Console spend limit.
- The SDK is pinned to 1.20.0 rather than the newest release. pnpm's minimum release age
  rule refuses packages published in the last day, and we kept that protection instead of
  adding an exception.
- Changing the prompt or the model means bumping `promptVersion` or `model` in
  `lib/ai/config.ts`, which regenerates summaries on next use.
- Summaries describe what scouts wrote. They are not an independent evaluation of the
  player, and the UI says so.
