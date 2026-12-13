"use client";

import { Kbd } from "@/components/ui/CommandPalette";
import { IconSearch } from "@/components/ui/icons";
import { SportToggle } from "@/components/layout/SportToggle";
import { UserMenu } from "@/components/layout/UserMenu";
import type { SessionUser } from "@/lib/auth/users";
import type { Sport } from "@/lib/sport";

export function TopBar({
  user,
  sport,
  onSportChange,
  onOpenPalette,
}: {
  user: SessionUser;
  sport: Sport;
  onSportChange: (sport: Sport) => void;
  onOpenPalette: () => void;
}) {
  return (
    <header className="flex h-12 shrink-0 items-center gap-3 border-b border-line bg-surface px-3 lg:px-4">
      <SportToggle value={sport} onChange={onSportChange} />
      <button
        type="button"
        onClick={onOpenPalette}
        className="flex h-8 w-full max-w-md items-center gap-2 rounded-md border border-line bg-canvas px-2.5 text-sm text-fg-subtle transition-colors hover:border-line-strong"
      >
        <IconSearch className="size-4" />
        <span className="flex-1 truncate text-left">Search or jump to…</span>
        <span className="hidden gap-0.5 sm:flex" aria-hidden="true">
          <Kbd>⌘</Kbd>
          <Kbd>K</Kbd>
        </span>
        <span className="sr-only">(Command K or Control K)</span>
      </button>
      <div className="ml-auto">
        <UserMenu user={user} />
      </div>
    </header>
  );
}
