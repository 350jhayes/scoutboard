"use client";

import { useEffect, useRef, useState } from "react";
import { BOARD_LIMITS } from "@/lib/boards/config";

/**
 * A tier divider's name. Editors click it to rename inline: Enter or leaving the field
 * saves, Escape cancels, and a blank name keeps the old one.
 */
export function TierLabel({
  label,
  editable,
  onRename,
}: {
  label: string;
  editable: boolean;
  onRename: (label: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(label);
  const input = useRef<HTMLInputElement>(null);
  const cancelled = useRef(false);
  // Renaming starts from a deliberate click, so moving focus into the field is expected.
  useEffect(() => {
    if (editing) input.current?.select();
  }, [editing]);
  const heading = "font-display text-sm font-semibold tracking-wider text-fg uppercase";

  if (!editable) return <span className={heading}>{label}</span>;

  function finish(save: boolean) {
    const next = draft.trim();
    if (save && next && next !== label) onRename(next);
    setDraft(label);
    setEditing(false);
  }

  if (editing) {
    return (
      <input
        ref={input}
        aria-label="Tier name"
        value={draft}
        maxLength={BOARD_LIMITS.tierLabelMax}
        onChange={(e) => setDraft(e.target.value)}
        // Enter and Escape both leave the field; blur then finishes exactly once.
        onBlur={() => {
          finish(!cancelled.current);
          cancelled.current = false;
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") cancelled.current = true;
          if (e.key === "Enter" || e.key === "Escape") e.currentTarget.blur();
        }}
        className="h-7 w-64 rounded border border-line-strong bg-canvas px-2 text-sm text-fg"
      />
    );
  }

  return (
    <button
      type="button"
      onClick={() => {
        setDraft(label);
        setEditing(true);
      }}
      title="Rename tier"
      aria-label={`Rename tier ${label}`}
      className={`${heading} rounded px-1 -mx-1 hover:bg-overlay`}
    >
      {label}
    </button>
  );
}
