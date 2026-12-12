"use client";

import { Command } from "cmdk";
import { useEffect } from "react";
import { Dialog } from "@/components/ui/Dialog";

export type PaletteCommand = {
  id: string;
  label: string;
  group: string;
  /** Extra search terms. */
  keywords?: string[];
  hint?: string;
  run: () => void;
};

/** Results fetched from the server (players now; reports and boards later). */
export type PaletteResultGroup = {
  heading: string;
  items: PaletteCommand[];
  loading: boolean;
  error: boolean;
};

/** Opens the palette on Cmd+K (macOS) or Ctrl+K (everything else). */
export function useCommandPaletteShortcut(toggle: () => void) {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        toggle();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toggle]);
}

export function matchesQuery(command: PaletteCommand, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [command.label, ...(command.keywords ?? [])].some((text) =>
    text.toLowerCase().includes(q),
  );
}

const GROUP_HEADING =
  "[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:pt-2 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-fg-subtle [&_[cmdk-group-heading]]:uppercase";

/**
 * Command palette. Filtering is done here rather than by cmdk, because server results are
 * already filtered and must not be re-filtered on the client.
 */
export function CommandPalette({
  open,
  onClose,
  commands,
  query,
  onQueryChange,
  results = [],
}: {
  open: boolean;
  onClose: () => void;
  commands: PaletteCommand[];
  query: string;
  onQueryChange: (query: string) => void;
  results?: PaletteResultGroup[];
}) {
  const visible = commands.filter((c) => matchesQuery(c, query));
  const groups = Array.from(new Set(visible.map((c) => c.group)));
  const loading = results.some((r) => r.loading);
  const hasResults = visible.length > 0 || results.some((r) => r.items.length > 0);

  function renderItem(c: PaletteCommand) {
    return (
      <Command.Item
        key={c.id}
        value={c.id}
        onSelect={() => {
          onClose();
          c.run();
        }}
        className="flex h-9 cursor-pointer items-center justify-between gap-3 rounded px-2.5 text-sm text-fg-muted data-[selected=true]:bg-raised data-[selected=true]:text-fg"
      >
        <span className="truncate">{c.label}</span>
        {c.hint && <span className="shrink-0 text-xs text-fg-subtle">{c.hint}</span>}
      </Command.Item>
    );
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      label="Command palette"
      className="mt-[12vh] mb-auto w-[min(36rem,92vw)]"
    >
      <Command label="Command palette" loop shouldFilter={false} className="flex flex-col">
        <Command.Input
          data-autofocus
          value={query}
          onValueChange={onQueryChange}
          placeholder="Jump to a page, player, report or board…"
          className="h-11 w-full border-b border-line bg-transparent px-4 text-sm text-fg outline-none placeholder:text-fg-subtle"
        />
        <Command.List className="max-h-80 overflow-y-auto p-1.5">
          {loading && !hasResults && (
            <Command.Loading>
              <p className="px-3 py-6 text-center text-sm text-fg-muted">Searching…</p>
            </Command.Loading>
          )}
          {!loading && !hasResults && (
            <Command.Empty className="px-3 py-6 text-center text-sm text-fg-muted">
              No results.
            </Command.Empty>
          )}
          {results.map(
            (group) =>
              (group.items.length > 0 || group.error) && (
                <Command.Group
                  key={group.heading}
                  heading={group.heading}
                  className={GROUP_HEADING}
                >
                  {group.error ? (
                    <p className="px-2.5 py-2 text-sm text-danger">Search failed. Try again.</p>
                  ) : (
                    group.items.map(renderItem)
                  )}
                </Command.Group>
              ),
          )}
          {groups.map((group) => (
            <Command.Group key={group} heading={group} className={GROUP_HEADING}>
              {visible.filter((c) => c.group === group).map(renderItem)}
            </Command.Group>
          ))}
        </Command.List>
        <div className="flex items-center gap-3 border-t border-line px-3 py-2 text-[11px] text-fg-subtle">
          <span>
            <Kbd>↑</Kbd> <Kbd>↓</Kbd> navigate
          </span>
          <span>
            <Kbd>↵</Kbd> open
          </span>
          <span>
            <Kbd>esc</Kbd> close
          </span>
        </div>
      </Command>
    </Dialog>
  );
}

export function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="inline-flex h-4.5 min-w-4.5 items-center justify-center rounded border border-line-strong bg-raised px-1 font-sans text-[10px] text-fg-muted">
      {children}
    </kbd>
  );
}
