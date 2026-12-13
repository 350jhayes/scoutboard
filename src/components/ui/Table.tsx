import type { HTMLAttributes, TdHTMLAttributes, ThHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

/**
 * Low-level table parts: compact rows, sticky header, hover-revealed row actions.
 * Most screens should use <DataTable>, which adds sorting, loading and empty states.
 */
export function TableContainer({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("relative overflow-auto rounded-lg border border-line bg-surface", className)}
      {...props}
    />
  );
}

export function Table({ className, ...props }: HTMLAttributes<HTMLTableElement>) {
  return <table className={cn("w-full border-collapse text-sm", className)} {...props} />;
}

export function THead({ className, ...props }: HTMLAttributes<HTMLTableSectionElement>) {
  return <thead className={cn("sticky top-0 z-10 bg-raised", className)} {...props} />;
}

export function TBody(props: HTMLAttributes<HTMLTableSectionElement>) {
  return <tbody {...props} />;
}

export function Tr({ className, ...props }: HTMLAttributes<HTMLTableRowElement>) {
  return (
    <tr
      className={cn(
        "group border-b border-line last:border-b-0 transition-colors hover:bg-raised/60",
        className,
      )}
      {...props}
    />
  );
}

export type Align = "left" | "right" | "center";
const ALIGN: Record<Align, string> = {
  left: "text-left",
  right: "text-right",
  center: "text-center",
};

export type SortDirection = "asc" | "desc";

export function Th({
  className,
  align = "left",
  sortDirection,
  onSort,
  children,
  ...props
}: ThHTMLAttributes<HTMLTableCellElement> & {
  align?: Align;
  /** Current sort on this column, or null if sortable but unsorted. Omit for unsortable. */
  sortDirection?: SortDirection | null;
  onSort?: () => void;
}) {
  const sortable = onSort !== undefined;
  const ariaSort =
    sortDirection === "asc" ? "ascending" : sortDirection === "desc" ? "descending" : undefined;
  return (
    <th
      scope="col"
      aria-sort={sortable ? (ariaSort ?? "none") : undefined}
      className={cn(
        "h-8 px-3 text-[11px] font-semibold tracking-wider whitespace-nowrap text-fg-muted uppercase",
        "shadow-[inset_0_-1px_0_var(--color-line)]",
        ALIGN[align],
        className,
      )}
      {...props}
    >
      {sortable ? (
        <button
          type="button"
          onClick={onSort}
          className={cn(
            "inline-flex items-center gap-1 uppercase hover:text-fg",
            align === "right" && "flex-row-reverse",
            sortDirection && "text-fg",
          )}
        >
          {children}
          <span aria-hidden="true" className="w-2 text-[9px]">
            {sortDirection === "asc" ? "▲" : sortDirection === "desc" ? "▼" : ""}
          </span>
        </button>
      ) : (
        children
      )}
    </th>
  );
}

export function Td({
  className,
  align = "left",
  ...props
}: TdHTMLAttributes<HTMLTableCellElement> & { align?: Align }) {
  // Right-aligned and centered cells hold numbers: use tabular figures so they line up.
  return (
    <td
      className={cn(
        "h-9 px-3 whitespace-nowrap",
        ALIGN[align],
        align !== "left" && "tabular-nums",
        className,
      )}
      {...props}
    />
  );
}

/** Row actions: shown on row hover or when anything in the row has keyboard focus. */
export function RowActions({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex justify-end gap-1 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100">
      {children}
    </div>
  );
}
