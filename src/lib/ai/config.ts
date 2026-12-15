/**
 * AI scouting summaries: the only place their model, limits and prompt version live.
 * Changing PROMPT_VERSION or the model invalidates every cached summary (it's part of the
 * cache key), so old summaries are regenerated with the new prompt on next use.
 */
export const AI_CONFIG = {
  model: "claude-opus-5-5",
  /** Summaries are short and well-specified; medium is this model's default, set explicitly. */
  effort: "medium",
  maxTokens: 16_000,
  /** Server-side timeout for one generation (the route's maxDuration is a bit longer). */
  timeoutMs: 55_000,
  /** Most recent approved reports sent to the model. */
  maxReports: 12,
  promptVersion: "summary-v1",
  /** Cached summaries are deleted after this long, so the collection stays small. */
  cacheDays: 30,
} as const;

/** Spending guards. Generations count against both; cached summaries cost nothing. */
export const AI_LIMITS = {
  /** Per user, per hour (POST requests to generate). */
  perUserPerHour: 10,
  /** Whole site, per UTC day (actual model calls). */
  sitePerDay: 25,
} as const;

/** Display caps; the prompt asks for these and the output is trimmed to them. */
export const SUMMARY_LIMITS = {
  strengths: 4,
  concerns: 4,
  disagreements: 3,
} as const;
