/**
 * Search tokens: lowercase, accent-free words from a player's name and school. Stored on
 * each player under a multikey index so prefix searches ("dav", "cascade st") use the index.
 */
export function normalizeText(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ");
}

export function tokenize(value: string): string[] {
  return normalizeText(value)
    .split(/[\s-]+/)
    .filter(Boolean);
}

export function buildSearchTokens(parts: string[]): string[] {
  return [...new Set(parts.flatMap(tokenize))];
}

export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** "Dav smi" → [/^dav/, /^smi/]: every term must prefix-match some token. */
export function searchTermRegexes(query: string): RegExp[] {
  return tokenize(query)
    .slice(0, 5)
    .map((term) => new RegExp(`^${escapeRegex(term)}`));
}
