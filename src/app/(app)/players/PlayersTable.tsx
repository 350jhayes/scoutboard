"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import { buttonClasses } from "@/components/ui/Button";
import { DataTable, type Column, type SortState } from "@/components/ui/DataTable";
import { GradeChip } from "@/components/ui/GradeChip";
import { CONSENSUS_PRECISION } from "@/lib/grades";
import { LIST_MEASUREMENT, measurementDef } from "@/lib/players/config";
import {
  DEFAULT_SORT,
  defaultDirFor,
  hasActiveFilters,
  type PlayerFilters,
  type SortKey,
} from "@/lib/players/filters";
import { formatHeight, formatMeasurement, formatRound, fullName } from "@/lib/players/format";
import type { PlayerListItem } from "@/lib/players/queries";

/** Team colors are data, so they reach CSS through a variable rather than a class. */
export function teamColorStyle(color: string): CSSProperties {
  return { "--team": color } as CSSProperties;
}

export function PlayersTable({
  filters,
  items,
  onChange,
}: {
  filters: PlayerFilters;
  items: PlayerListItem[];
  onChange: (patch: Partial<PlayerFilters>) => void;
}) {
  const measure = measurementDef(filters.sport, LIST_MEASUREMENT[filters.sport])!;

  const columns: Column<PlayerListItem>[] = [
    {
      key: "name",
      header: "Player",
      sortable: true, // sorted on the server
      cell: (p) => (
        <span className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            style={teamColorStyle(p.school.primaryColor)}
            className="h-4 w-1 shrink-0 rounded-full bg-(--team)"
          />
          <Link href={`/players/${p.id}`} className="font-medium text-fg hover:text-accent">
            {fullName(p)}
          </Link>
        </span>
      ),
    },
    {
      key: "position",
      header: "Pos",
      sortable: true,
      cell: (p) => <span className="text-fg-muted">{p.position}</span>,
    },
    {
      key: "school",
      header: "School",
      sortable: true,
      className: "hidden lg:table-cell",
      cell: (p) => <span className="text-fg-muted">{p.school.name}</span>,
    },
    {
      key: "class",
      header: "Class",
      sortable: true,
      className: "hidden lg:table-cell",
      cell: (p) => <span className="text-fg-muted">{p.classYear}</span>,
    },
    {
      key: "height",
      header: "Ht",
      align: "right",
      sortable: true,
      cell: (p) => (p.heightIn ? formatHeight(p.heightIn) : "–"),
    },
    {
      key: "weight",
      header: "Wt",
      align: "right",
      sortable: true,
      className: "hidden lg:table-cell",
      cell: (p) => p.weightLb ?? "–",
    },
    {
      key: "measure",
      header: (
        <abbr title={measure.label} className="no-underline">
          {measure.short}
        </abbr>
      ),
      align: "right",
      sortable: true,
      cell: (p) => formatMeasurement(p.listMeasure, measure.format),
    },
    {
      key: "round",
      header: "Proj",
      align: "right",
      sortable: true,
      cell: (p) => (
        <span className="text-fg-muted">
          {p.projectedRound ? formatRound(p.projectedRound) : "–"}
        </span>
      ),
    },
    {
      key: "grade",
      header: "Grade",
      align: "right",
      sortable: true,
      cell: (p) => <GradeChip value={p.grade} precision={CONSENSUS_PRECISION} />,
    },
  ];

  const sort: SortState = { key: filters.sort, direction: filters.dir };

  return (
    <DataTable
      caption={`${filters.sport.toUpperCase()} players`}
      columns={columns}
      rows={items}
      getRowId={(p) => p.id}
      sort={sort}
      initialDirectionFor={(key) => defaultDirFor(key as SortKey, filters.sport)}
      onSortChange={(next) =>
        onChange(
          next
            ? { sort: next.key as SortKey, dir: next.direction }
            : { sort: DEFAULT_SORT, dir: defaultDirFor(DEFAULT_SORT, filters.sport) },
        )
      }
      rowActions={(p) => (
        <Link
          href={`/players/${p.id}`}
          className={buttonClasses("ghost", "sm")}
          aria-label={`View ${fullName(p)}`}
        >
          View
        </Link>
      )}
      empty={
        hasActiveFilters(filters)
          ? {
              title: "No players match",
              description: "Try a different search or loosen the filters.",
              action: (
                <button
                  type="button"
                  className={buttonClasses("secondary", "sm")}
                  onClick={() =>
                    onChange({
                      q: undefined,
                      position: undefined,
                      classYear: undefined,
                      round: undefined,
                      minGrade: undefined,
                    })
                  }
                >
                  Clear filters
                </button>
              ),
            }
          : { title: "No players yet", description: "Run pnpm seed to load the demo draft class." }
      }
      className="max-h-[calc(100dvh-19rem)] min-h-64"
    />
  );
}
