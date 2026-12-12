"use client";

import { IconSignOut } from "@/components/ui/icons";
import { Badge } from "@/components/ui/Badge";
import { signOutAction } from "@/lib/auth/actions";
import { ROLE_LABELS } from "@/lib/auth/roles";
import type { SessionUser } from "@/lib/auth/users";

/** Uses the native popover API: light-dismiss, Escape and focus return are built in. */
export function UserMenu({ user }: { user: SessionUser }) {
  const initials = user.name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <>
      <button
        type="button"
        popoverTarget="user-menu"
        className="flex items-center gap-2 rounded-md px-1.5 py-1 hover:bg-raised"
      >
        {/* Visible on lg+, still read by screen readers on smaller screens. */}
        <span className="sr-only text-right leading-tight whitespace-nowrap lg:not-sr-only lg:block">
          <span className="block text-sm text-fg">{user.name}</span>
          <span className="block text-[11px] text-fg-subtle">{ROLE_LABELS[user.role]}</span>
        </span>
        <span
          aria-hidden="true"
          className="flex size-7 items-center justify-center rounded-full bg-raised font-display text-xs font-bold text-fg"
        >
          {initials}
        </span>
      </button>
      <div
        id="user-menu"
        popover="auto"
        className="fixed inset-auto top-12 right-3 m-0 w-60 rounded-lg border border-line-strong bg-surface p-1.5 text-fg shadow-2xl shadow-canvas"
      >
        <div className="border-b border-line px-2.5 pt-1.5 pb-2.5">
          <p className="truncate text-sm">{user.name}</p>
          <p className="truncate text-xs text-fg-subtle">{user.email}</p>
          <Badge tone="accent" className="mt-2">
            {ROLE_LABELS[user.role]}
          </Badge>
        </div>
        <form action={signOutAction}>
          <button
            type="submit"
            className="mt-1 flex h-8 w-full items-center gap-2 rounded px-2.5 text-sm text-fg-muted hover:bg-raised hover:text-fg"
          >
            <IconSignOut className="size-4" />
            Sign out
          </button>
        </form>
      </div>
    </>
  );
}
