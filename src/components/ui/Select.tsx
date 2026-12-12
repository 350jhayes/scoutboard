import type { SelectHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

export type SelectOption = { value: string; label: string };

/** Native <select>: full keyboard and screen-reader support for free. */
export function Select({
  label,
  options,
  placeholder,
  className,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & {
  /** Visible label; also the accessible name. */
  label: string;
  options: SelectOption[];
  /** Label of the empty "any" option. */
  placeholder?: string;
}) {
  return (
    <label className={cn("flex flex-col gap-1", className)}>
      <span className="text-[11px] font-medium tracking-wide text-fg-muted uppercase">{label}</span>
      <select
        className="h-8 rounded-md border border-line bg-canvas px-2 text-sm text-fg transition-colors hover:border-line-strong focus-visible:border-accent"
        {...props}
      >
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}
