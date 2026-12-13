import Link from "next/link";
import type { Route } from "next";
import { cn } from "@/lib/cn";

/**
 * Link-based pagination: works without JavaScript, every page has a shareable URL, and
 * the browser's back button just works.
 */
export function Pagination({
  page,
  pageCount,
  total,
  pageSize,
  hrefFor,
  label = "Pagination",
}: {
  page: number;
  pageCount: number;
  total: number;
  pageSize: number;
  hrefFor: (page: number) => string;
  label?: string;
}) {
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);

  return (
    <nav aria-label={label} className="flex flex-wrap items-center justify-between gap-3 text-sm">
      <p className="text-fg-muted">
        Showing <span className="text-fg">{from}</span>–<span className="text-fg">{to}</span> of{" "}
        <span className="text-fg">{total}</span>
      </p>
      {pageCount > 1 && (
        <ul className="flex items-center gap-1">
          <li>
            <PageLink href={hrefFor(page - 1)} disabled={page <= 1} label="Previous page">
              ‹ Prev
            </PageLink>
          </li>
          {pageWindow(page, pageCount).map((p, i) =>
            p === null ? (
              <li key={`gap-${i}`} aria-hidden="true" className="px-1 text-fg-subtle">
                …
              </li>
            ) : (
              <li key={p}>
                <PageLink href={hrefFor(p)} current={p === page} label={`Page ${p}`}>
                  {p}
                </PageLink>
              </li>
            ),
          )}
          <li>
            <PageLink href={hrefFor(page + 1)} disabled={page >= pageCount} label="Next page">
              Next ›
            </PageLink>
          </li>
        </ul>
      )}
    </nav>
  );
}

/** 1 … 4 5 [6] 7 8 … 12 */
export function pageWindow(page: number, pageCount: number): (number | null)[] {
  const pages = new Set(
    [1, pageCount, page - 1, page, page + 1].filter((p) => p >= 1 && p <= pageCount),
  );
  const sorted = [...pages].sort((a, b) => a - b);
  const out: (number | null)[] = [];
  sorted.forEach((p, i) => {
    const prev = sorted[i - 1];
    if (prev !== undefined && p - prev > 1) out.push(null);
    out.push(p);
  });
  return out;
}

function PageLink({
  href,
  current = false,
  disabled = false,
  label,
  children,
}: {
  href: string;
  current?: boolean;
  disabled?: boolean;
  label: string;
  children: React.ReactNode;
}) {
  const classes = cn(
    "inline-flex h-7 min-w-7 items-center justify-center rounded px-2 text-sm transition-colors",
    current ? "bg-raised text-fg font-semibold" : "text-fg-muted hover:bg-raised hover:text-fg",
  );
  if (disabled) {
    return (
      <span aria-disabled="true" className={cn(classes, "pointer-events-none opacity-40")}>
        {children}
      </span>
    );
  }
  return (
    <Link
      href={href as Route}
      aria-label={label}
      aria-current={current ? "page" : undefined}
      className={classes}
      scroll={false}
    >
      {children}
    </Link>
  );
}
