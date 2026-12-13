"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/cn";

/**
 * Modal built on the native <dialog> element: the browser provides focus trapping,
 * Escape to close, inert background and top-layer stacking for free.
 */
export function Dialog({
  open,
  onClose,
  label,
  className,
  children,
}: {
  open: boolean;
  onClose: () => void;
  /** Accessible name. */
  label: string;
  className?: string;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      // Children mount before this effect runs, so React's autoFocus fires too early.
      // Focus the marked element once the dialog is actually open.
      dialog.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    }
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-label={label}
      onClose={onClose}
      onMouseDown={(e) => {
        // Clicking the backdrop (the dialog element itself, outside the panel) closes it.
        if (e.target === e.currentTarget) onClose();
      }}
      className={cn(
        "m-auto rounded-lg border border-line-strong bg-surface p-0 text-fg shadow-2xl shadow-canvas",
        "backdrop:bg-canvas/70 open:animate-fade-in",
        className,
      )}
    >
      {open && children}
    </dialog>
  );
}
