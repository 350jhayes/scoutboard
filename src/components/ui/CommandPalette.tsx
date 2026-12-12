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

/**
 * Command palette shell. Phase 1 ships navigation and actions; later phases add
 * player, report and board search results as extra groups.
 */
export function CommandPalette({
  open,
  onClose,
  commands,
}: {
  open: boolean;
  onClose: () => void;
  commands: PaletteCommand[];
}) {
  const groups = Array.from(new Set(commands.map((c) => c.group)));

  return (
    <Dialog
      open={open}
      onClose={onClose}
      label="Command palette"
      className="mt-[12vh] mb-auto w-[min(36rem,92vw)]"
    >
      <Command label="Command palette" loop className="flex flex-col">
        <Command.Input
          data-autofocus
          placeholder="Jump to a page, player, report or board…"
          className="h-11 w-full border-b border-line bg-transparent px-4 text-sm text-fg outline-none placeholder:text-fg-subtle"
        />
        <Command.List className="max-h-80 overflow-y-auto p-1.5">
          <Command.Empty className="px-3 py-6 text-center text-sm text-fg-muted">
            No results.
          </Command.Empty>
          {groups.map((group) => (
            <Command.Group
              key={group}
              heading={group}
              className="[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:pt-2 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-fg-subtle [&_[cmdk-group-heading]]:uppercase"
            >
              {commands
                .filter((c) => c.group === group)
                .map((c) => (
                  <Command.Item
                    key={c.id}
                    value={`${c.label} ${c.id}`}
                    keywords={c.keywords}
                    onSelect={() => {
                      onClose();
                      c.run();
                    }}
                    className="flex h-9 cursor-pointer items-center justify-between rounded px-2.5 text-sm text-fg-muted data-[selected=true]:bg-raised data-[selected=true]:text-fg"
                  >
                    <span>{c.label}</span>
                    {c.hint && <span className="text-xs text-fg-subtle">{c.hint}</span>}
                  </Command.Item>
                ))}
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
