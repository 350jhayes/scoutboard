"use client";

import { cn } from "@/lib/cn";
import { SPORT_LABELS, SPORT_VALUES, type Sport } from "@/lib/sport";

/** Segmented control. A radio group under the hood, so arrow keys work natively. */
export function SportToggle({
  value,
  onChange,
}: {
  value: Sport;
  onChange: (sport: Sport) => void;
}) {
  return (
    <fieldset className="flex shrink-0 rounded-md border border-line bg-canvas p-0.5">
      <legend className="sr-only">Sport</legend>
      {SPORT_VALUES.map((sport) => (
        <label
          key={sport}
          className={cn(
            "cursor-pointer rounded px-2.5 py-1 font-display text-sm font-semibold tracking-wider uppercase transition-colors",
            "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-focus",
            value === sport ? "bg-raised text-fg" : "text-fg-muted hover:text-fg",
          )}
        >
          <input
            type="radio"
            name="sport"
            value={sport}
            checked={value === sport}
            onChange={() => onChange(sport)}
            className="sr-only"
          />
          {SPORT_LABELS[sport]}
        </label>
      ))}
    </fieldset>
  );
}
