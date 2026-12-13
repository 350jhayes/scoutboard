"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { IconSearch } from "@/components/ui/icons";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { gradeTier } from "@/lib/grades";
import { CLASS_LABELS, CLASS_YEARS, DRAFT_ROUNDS, POSITIONS } from "@/lib/players/config";
import { hasActiveFilters, type PlayerFilters } from "@/lib/players/filters";
import { SPORTS } from "@/lib/sport";

const SEARCH_DEBOUNCE_MS = 300;
const MIN_GRADES = [9, 8, 7, 6, 5];

export function PlayersFilters({
  filters,
  onChange,
}: {
  filters: PlayerFilters;
  onChange: (patch: Partial<PlayerFilters>) => void;
}) {
  const urlQuery = filters.q ?? "";
  const [query, setQuery] = useState(urlQuery);
  // What we last sent to the URL. Lets us tell our own updates apart from outside ones
  // (back button, "Clear filters"), so typing is never overwritten mid-word.
  const [sent, setSent] = useState(urlQuery);
  const [seenUrlQuery, setSeenUrlQuery] = useState(urlQuery);
  if (urlQuery !== seenUrlQuery) {
    setSeenUrlQuery(urlQuery);
    if (urlQuery !== sent) {
      setQuery(urlQuery);
      setSent(urlQuery);
    }
  }

  useEffect(() => {
    const next = query.trim();
    if (next === sent.trim()) return;
    const timer = setTimeout(() => {
      setSent(next);
      onChange({ q: next || undefined });
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [query, sent, onChange]);

  const classYears = CLASS_YEARS.filter((c) =>
    filters.sport === SPORTS.NFL ? c !== "FR" && c !== "PRO" : c !== "GR",
  );

  return (
    <form
      role="search"
      aria-label="Filter players"
      onSubmit={(e) => e.preventDefault()}
      className="flex flex-wrap items-end gap-3 rounded-lg border border-line bg-surface p-3"
    >
      <label className="flex min-w-56 flex-1 flex-col gap-1">
        <span className="text-[11px] font-medium tracking-wide text-fg-muted uppercase">
          Search
        </span>
        <span className="relative">
          <IconSearch className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-fg-subtle" />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Name or school"
            className="h-8 pl-8"
          />
        </span>
      </label>
      <Select
        label="Position"
        placeholder="All"
        value={filters.position ?? ""}
        onChange={(e) => onChange({ position: e.target.value || undefined })}
        options={POSITIONS[filters.sport].map((p) => ({
          value: p.code,
          label: `${p.code} · ${p.label}`,
        }))}
      />
      <Select
        label="Class"
        placeholder="All"
        value={filters.classYear ?? ""}
        onChange={(e) =>
          onChange({ classYear: (e.target.value || undefined) as PlayerFilters["classYear"] })
        }
        options={classYears.map((c) => ({ value: c, label: CLASS_LABELS[c] }))}
      />
      <Select
        label="Projected"
        placeholder="Any round"
        value={filters.round ? String(filters.round) : ""}
        onChange={(e) => onChange({ round: e.target.value ? Number(e.target.value) : undefined })}
        options={Array.from({ length: DRAFT_ROUNDS[filters.sport] }, (_, i) => ({
          value: String(i + 1),
          label: `Round ${i + 1}`,
        }))}
      />
      <Select
        label="Min grade"
        placeholder="Any"
        value={filters.minGrade ? String(filters.minGrade) : ""}
        onChange={(e) =>
          onChange({ minGrade: e.target.value ? Number(e.target.value) : undefined })
        }
        options={MIN_GRADES.map((g) => ({
          value: String(g),
          label: `${g}+ · ${gradeTier(g).label}`,
        }))}
      />
      {hasActiveFilters(filters) && (
        <Button
          variant="ghost"
          size="sm"
          className="mb-0.5"
          onClick={() => {
            setQuery("");
            setSent("");
            onChange({
              q: undefined,
              position: undefined,
              classYear: undefined,
              round: undefined,
              minGrade: undefined,
            });
          }}
        >
          Clear filters
        </Button>
      )}
    </form>
  );
}
