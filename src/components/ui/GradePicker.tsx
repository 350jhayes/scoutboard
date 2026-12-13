"use client";

import { useId } from "react";
import { cn } from "@/lib/cn";
import { GRADE_CHIP_CLASSES, GRADE_MAX, GRADE_MIN, gradeTier, type GradeStep } from "@/lib/grades";

const STEPS = Array.from(
  { length: GRADE_MAX - GRADE_MIN + 1 },
  (_, i) => (GRADE_MIN + i) as GradeStep,
);

/**
 * Whole-number 1–10 grade input on the shared color scale. Native radio buttons: one tab
 * stop per skill, arrow keys change the grade, screen readers announce "7 of 10, Starter".
 * `null` means not graded yet.
 */
export function GradePicker({
  label,
  description,
  value,
  onChange,
  name,
  error,
}: {
  label: string;
  description?: string;
  value: number | null;
  onChange: (value: number | null) => void;
  /** Radio group name (unique in the form). */
  name: string;
  error?: string;
}) {
  const id = useId();
  return (
    <fieldset
      className="grid gap-x-4 gap-y-1.5 sm:grid-cols-[minmax(10rem,1fr)_auto]"
      aria-describedby={description || error ? `${id}-desc` : undefined}
    >
      <legend className="sr-only">{label}</legend>
      <div aria-hidden="true">
        <p className="text-sm font-medium text-fg">{label}</p>
        {description && <p className="text-xs text-fg-subtle">{description}</p>}
      </div>
      <p id={`${id}-desc`} className="sr-only">
        {[description, error].filter(Boolean).join(". ")}
      </p>
      <div className="flex items-center gap-1">
        {STEPS.map((step) => {
          const checked = value === step;
          return (
            <label key={step} className="relative">
              <input
                type="radio"
                name={name}
                value={step}
                checked={checked}
                onChange={() => onChange(step)}
                aria-label={`${step} of 10, ${gradeTier(step).label}`}
                className="peer sr-only"
              />
              <span
                aria-hidden="true"
                className={cn(
                  "flex size-7 cursor-pointer items-center justify-center rounded text-xs font-semibold tabular-nums transition-colors",
                  "peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-focus",
                  checked
                    ? cn(GRADE_CHIP_CLASSES[step], "text-fg-inverse")
                    : "border border-line text-fg-muted hover:border-line-strong hover:text-fg",
                )}
              >
                {step}
              </span>
            </label>
          );
        })}
        <button
          type="button"
          onClick={() => onChange(null)}
          disabled={value === null}
          className="ml-1 rounded px-1.5 text-xs text-fg-subtle hover:text-fg disabled:invisible"
          aria-label={`Clear ${label} grade`}
        >
          Clear
        </button>
      </div>
      {error && <p className="text-xs text-danger sm:col-span-2">{error}</p>}
    </fieldset>
  );
}
