"use client";

import { useQuery } from "@tanstack/react-query";
import { Command } from "cmdk";
import { useState } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { GradeChip } from "@/components/ui/GradeChip";
import { apiGet } from "@/lib/api/client";
import { CONSENSUS_PRECISION } from "@/lib/grades";
import { useDebouncedValue } from "@/lib/hooks/useDebouncedValue";
import { fullName } from "@/lib/players/format";
import type { PlayerSearchResult } from "@/lib/players/queries";
import type { Sport } from "@/lib/sport";

const MIN_QUERY = 2;

/**
 * Search-and-pick a player in a modal (cmdk handles the listbox keyboard and ARIA).
 * Used to start a report and to choose a player comparison.
 */
export function PlayerPickerDialog({
  open,
  onClose,
  onPick,
  title,
  sport,
  excludeIds = [],
}: {
  open: boolean;
  onClose: () => void;
  onPick: (player: PlayerSearchResult) => void;
  title: string;
  /** Limit results to one sport. */
  sport?: Sport;
  excludeIds?: string[];
}) {
  const [query, setQuery] = useState("");
  const term = useDebouncedValue(query.trim(), 200);
  const active = open && term.length >= MIN_QUERY;

  const { data, isFetching, isError } = useQuery({
    queryKey: ["players", "search", term, sport ?? "all"],
    queryFn: ({ signal }) =>
      apiGet<PlayerSearchResult[]>(
        `/api/players/search?q=${encodeURIComponent(term)}&limit=10${sport ? `&sport=${sport}` : ""}`,
        { signal },
      ),
    enabled: active,
    staleTime: 60_000,
  });
  const results = (data ?? []).filter((p) => !excludeIds.includes(p.id));

  function close() {
    setQuery("");
    onClose();
  }

  return (
    <Dialog
      open={open}
      onClose={close}
      label={title}
      className="mt-[12vh] mb-auto w-[min(32rem,92vw)]"
    >
      <Command label={title} loop shouldFilter={false} className="flex flex-col">
        <div className="border-b border-line px-4 pt-3">
          <h2 className="text-sm text-fg">{title}</h2>
        </div>
        <Command.Input
          data-autofocus
          value={query}
          onValueChange={setQuery}
          placeholder="Search players by name or school…"
          className="h-11 w-full border-b border-line bg-transparent px-4 text-sm text-fg outline-none placeholder:text-fg-subtle"
        />
        <Command.List className="max-h-72 overflow-y-auto p-1.5">
          {!active && (
            <p className="px-3 py-6 text-center text-sm text-fg-muted">
              Type at least {MIN_QUERY} letters.
            </p>
          )}
          {active && isFetching && !data && (
            <Command.Loading>
              <p className="px-3 py-6 text-center text-sm text-fg-muted">Searching…</p>
            </Command.Loading>
          )}
          {active && isError && (
            <p className="px-3 py-6 text-center text-sm text-danger">Search failed. Try again.</p>
          )}
          {active && data && results.length === 0 && (
            <p className="px-3 py-6 text-center text-sm text-fg-muted">No players found.</p>
          )}
          {active &&
            results.map((p) => (
              <Command.Item
                key={p.id}
                value={p.id}
                onSelect={() => {
                  onPick(p);
                  close();
                }}
                className="flex h-9 cursor-pointer items-center justify-between gap-3 rounded px-2.5 text-sm text-fg-muted data-[selected=true]:bg-raised data-[selected=true]:text-fg"
              >
                <span className="truncate">
                  <span className="text-fg">{fullName(p)}</span> · {p.position} · {p.schoolAbbr}
                </span>
                <GradeChip value={p.grade} precision={CONSENSUS_PRECISION} />
              </Command.Item>
            ))}
        </Command.List>
      </Command>
    </Dialog>
  );
}
