"use client";

import { useMemo, useState } from "react";
import { cn } from "@/lib/cn";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import {
  RowActions,
  TBody,
  THead,
  Table,
  TableContainer,
  Td,
  Th,
  Tr,
  type Align,
  type SortDirection,
} from "@/components/ui/Table";

export type Column<Row> = {
  key: string;
  header: React.ReactNode;
  cell: (row: Row) => React.ReactNode;
  /** Value used for client-side sorting. Providing it makes the column sortable. */
  sortValue?: (row: Row) => string | number | null | undefined;
  /** Mark sortable without a sortValue, e.g. when the server sorts (controlled mode). */
  sortable?: boolean;
  align?: Align;
  className?: string;
};

export type SortState = { key: string; direction: SortDirection } | null;

function isSortable<Row>(col: Column<Row>): boolean {
  return col.sortable ?? col.sortValue !== undefined;
}

/**
 * Sortable, compact table. Sorting is client-side by default; pass `sort` and
 * `onSortChange` to control it (e.g. server-side sorting with pagination).
 */
export function DataTable<Row>({
  columns,
  rows,
  getRowId,
  caption,
  rowActions,
  loading = false,
  empty,
  sort: controlledSort,
  defaultSort = null,
  onSortChange,
  initialDirectionFor,
  className,
}: {
  columns: Column<Row>[];
  rows: Row[];
  getRowId: (row: Row) => string;
  /** Accessible table name (visually hidden). */
  caption: string;
  rowActions?: (row: Row) => React.ReactNode;
  loading?: boolean;
  empty?: { title: string; description?: React.ReactNode; action?: React.ReactNode };
  sort?: SortState;
  defaultSort?: SortState;
  onSortChange?: (sort: SortState) => void;
  /** Direction a column sorts in on first click (default "asc"), e.g. "desc" for grades. */
  initialDirectionFor?: (key: string) => SortDirection;
  className?: string;
}) {
  const [internalSort, setInternalSort] = useState<SortState>(defaultSort);
  const controlled = controlledSort !== undefined;
  const sort = controlled ? controlledSort : internalSort;

  function toggleSort(key: string) {
    const first = initialDirectionFor?.(key) ?? "asc";
    const second: SortDirection = first === "asc" ? "desc" : "asc";
    // Cycle: first direction → opposite → unsorted.
    const next: SortState =
      sort?.key !== key
        ? { key, direction: first }
        : sort.direction === first
          ? { key, direction: second }
          : null;
    if (!controlled) setInternalSort(next);
    onSortChange?.(next);
  }

  const sortedRows = useMemo(() => {
    if (controlled || !sort) return rows;
    const column = columns.find((c) => c.key === sort.key);
    if (!column?.sortValue) return rows;
    const get = column.sortValue;
    const factor = sort.direction === "asc" ? 1 : -1;
    return [...rows].sort((a, b) => {
      const av = get(a);
      const bv = get(b);
      if (av == null && bv == null) return 0;
      if (av == null) return 1; // empty values always last
      if (bv == null) return -1;
      return (av < bv ? -1 : av > bv ? 1 : 0) * factor;
    });
  }, [rows, columns, sort, controlled]);

  const colCount = columns.length + (rowActions ? 1 : 0);

  return (
    <TableContainer className={className} aria-busy={loading || undefined}>
      <Table>
        <caption className="sr-only">{caption}</caption>
        <THead>
          <tr>
            {columns.map((col) => (
              <Th
                key={col.key}
                align={col.align}
                className={col.className}
                sortDirection={
                  isSortable(col) ? (sort?.key === col.key ? sort.direction : null) : undefined
                }
                onSort={isSortable(col) ? () => toggleSort(col.key) : undefined}
              >
                {col.header}
              </Th>
            ))}
            {rowActions && (
              <Th align="right">
                <span className="sr-only">Actions</span>
              </Th>
            )}
          </tr>
        </THead>
        <TBody>
          {loading ? (
            Array.from({ length: 8 }, (_, i) => (
              <Tr key={i}>
                {Array.from({ length: colCount }, (_, j) => (
                  <Td key={j}>
                    <Skeleton className="h-3.5 w-full max-w-32" />
                  </Td>
                ))}
              </Tr>
            ))
          ) : sortedRows.length === 0 ? (
            <tr>
              <td colSpan={colCount} className="p-4">
                <EmptyState
                  title={empty?.title ?? "Nothing here yet"}
                  description={empty?.description}
                  action={empty?.action}
                  className="border-0"
                />
              </td>
            </tr>
          ) : (
            sortedRows.map((row) => (
              <Tr key={getRowId(row)}>
                {columns.map((col) => (
                  <Td key={col.key} align={col.align} className={cn(col.className)}>
                    {col.cell(row)}
                  </Td>
                ))}
                {rowActions && (
                  <Td align="right">
                    <RowActions>{rowActions(row)}</RowActions>
                  </Td>
                )}
              </Tr>
            ))
          )}
        </TBody>
      </Table>
    </TableContainer>
  );
}
