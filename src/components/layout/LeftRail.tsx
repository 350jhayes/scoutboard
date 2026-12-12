"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { IconChevronsLeft } from "@/components/ui/icons";
import type { NavItem } from "@/components/layout/nav";
import { cn } from "@/lib/cn";

const SECTION_LABELS: Record<NavItem["section"], string> = {
  main: "Scouting",
  management: "Admin",
};

export function LeftRail({
  items,
  collapsed,
  onToggle,
}: {
  items: NavItem[];
  collapsed: boolean;
  onToggle: () => void;
}) {
  const pathname = usePathname();
  const sections = (["main", "management"] as const).filter((s) =>
    items.some((i) => i.section === s),
  );

  return (
    <nav
      aria-label="Primary"
      className={cn(
        "flex shrink-0 flex-col border-r border-line bg-surface transition-[width]",
        collapsed ? "w-14" : "w-56",
      )}
    >
      <div className="flex h-12 items-center gap-2 border-b border-line px-4">
        <span aria-hidden="true" className="size-2.5 shrink-0 rounded-sm bg-accent" />
        {!collapsed && (
          <span className="font-display text-lg font-bold tracking-wider uppercase">
            ScoutBoard
          </span>
        )}
      </div>

      <div className="flex-1 overflow-y-auto py-3">
        {sections.map((section) => (
          <div key={section} className="mb-3">
            {!collapsed && (
              <p className="px-4 pb-1 text-[10px] font-semibold tracking-widest text-fg-subtle uppercase">
                {SECTION_LABELS[section]}
              </p>
            )}
            <ul className="space-y-0.5 px-2">
              {items
                .filter((i) => i.section === section)
                .map((item) => {
                  const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                  const Icon = item.icon;
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        aria-current={active ? "page" : undefined}
                        title={collapsed ? item.label : undefined}
                        className={cn(
                          "flex h-8 items-center gap-2.5 rounded-md px-2 text-sm transition-colors",
                          active
                            ? "bg-raised text-fg shadow-[inset_2px_0_0_var(--color-accent)]"
                            : "text-fg-muted hover:bg-raised hover:text-fg",
                        )}
                      >
                        <Icon className="size-4 shrink-0" />
                        <span className={cn(collapsed && "sr-only")}>{item.label}</span>
                      </Link>
                    </li>
                  );
                })}
            </ul>
          </div>
        ))}
      </div>

      <button
        type="button"
        onClick={onToggle}
        aria-expanded={!collapsed}
        aria-label={collapsed ? "Expand navigation" : "Collapse navigation"}
        className="flex h-10 items-center gap-2 border-t border-line px-4 text-xs text-fg-muted hover:text-fg"
      >
        <IconChevronsLeft
          className={cn("size-4 transition-transform", collapsed && "rotate-180")}
        />
        {!collapsed && <span>Collapse</span>}
      </button>
    </nav>
  );
}
