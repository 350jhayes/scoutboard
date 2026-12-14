/**
 * Whether a debounced live search should show "Searching…": from the moment the typed text
 * differs from the last searched term until the server answers. Without the first half,
 * the debounce delay (and keepPreviousData's stale empty result) flashes "No results."
 */
export function isSearchPending({
  query,
  term,
  enabled,
  isFetching,
  minLength,
}: {
  /** What the user has typed, trimmed. */
  query: string;
  /** The debounced term the request uses. */
  term: string;
  enabled: boolean;
  isFetching: boolean;
  minLength: number;
}): boolean {
  if (!enabled || query.length < minLength) return false;
  return query !== term || isFetching;
}
