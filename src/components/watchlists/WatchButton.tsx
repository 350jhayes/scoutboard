"use client";

import type { Route } from "next";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { IconStar } from "@/components/ui/icons";
import { apiSend, errorMessage } from "@/lib/api/client";
import type { WatchMembership } from "@/lib/boards/queries";
import { cn } from "@/lib/cn";

/**
 * "Watch" toggles the player on your default watchlist; "Lists" picks any of your lists.
 * Changes show at once and roll back if the server says no.
 */
export function WatchButton({
  playerId,
  playerName,
  lists: initialLists,
}: {
  playerId: string;
  playerName: string;
  lists: WatchMembership[];
}) {
  const [lists, setLists] = useState(initialLists);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const defaultList = lists.find((l) => l.isDefault);
  const watching = defaultList?.contains ?? false;
  const onLists = lists.filter((l) => l.contains).length;

  async function toggle(list: WatchMembership) {
    const next = !list.contains;
    const set = (contains: boolean) =>
      setLists((current) => current.map((l) => (l.id === list.id ? { ...l, contains } : l)));
    setPending(list.id);
    setError(null);
    set(next);
    try {
      if (next) {
        await apiSend("POST", `/api/watchlists/${list.id}/players`, { playerId });
      } else {
        await apiSend("DELETE", `/api/watchlists/${list.id}/players/${playerId}`);
      }
    } catch (err) {
      set(!next);
      setError(errorMessage(err));
    } finally {
      setPending(null);
    }
  }

  if (!defaultList) return null;

  return (
    <div className="flex items-center gap-2">
      <Button
        variant={watching ? "primary" : "secondary"}
        size="sm"
        aria-pressed={watching}
        disabled={pending !== null}
        onClick={() => void toggle(defaultList)}
      >
        <IconStar filled={watching} className="size-3.5" />
        {watching ? "Watching" : "Watch"}
      </Button>
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
        Lists{onLists ? ` (${onLists})` : ""}
      </Button>
      {error && !open && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        label={`Watchlists for ${playerName}`}
        className="w-[min(24rem,92vw)]"
      >
        <div className="space-y-3 p-5">
          <h2 className="text-lg text-fg">Add {playerName} to…</h2>
          <ul className="space-y-1">
            {lists.map((list, i) => (
              <li key={list.id}>
                <label
                  className={cn(
                    "flex cursor-pointer items-center gap-2.5 rounded px-2 py-1.5 text-sm hover:bg-raised",
                    pending === list.id && "opacity-60",
                  )}
                >
                  <input
                    type="checkbox"
                    className="size-4 accent-accent"
                    checked={list.contains}
                    disabled={pending !== null}
                    onChange={() => void toggle(list)}
                    data-autofocus={i === 0 ? true : undefined}
                  />
                  <span className="flex-1 text-fg">{list.name}</span>
                  <span className="text-xs text-fg-subtle">
                    {list.isDefault ? "Default" : list.shared ? "Shared" : "Private"}
                  </span>
                </label>
              </li>
            ))}
          </ul>
          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
          <div className="flex items-center justify-between gap-2">
            <Link href={"/watchlists" as Route} className="text-xs text-fg-muted hover:text-fg">
              Manage watchlists →
            </Link>
            <Button onClick={() => setOpen(false)}>Done</Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
