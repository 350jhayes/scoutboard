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
  /** Provide to make the column sortable (client-side sort uses it too). */
  sortValue?: (row: Row) => string | number | null | undefined;
  align?: Align;
  className?: string;
};

export type SortState = { key: string; direction: SortDirection } | null;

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
  className?: string;
}) {
  const [internalSort, setInternalSort] = useState<SortState>(defaultSort);
  const controlled = controlledSort !== undefined;
  const sort = controlled ? controlledSort : internalSort;

  function toggleSort(key: string) {
    const next: SortState =
      sort?.key !== key
        ? { key, direction: "asc" }
        : sort.direction === "asc"
          ? { key, direction: "desc" }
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
                  col.sortValue ? (sort?.key === col.key ? sort.direction : null) : undefined
                }
                onSort={col.sortValue ? () => toggleSort(col.key) : undefined}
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
