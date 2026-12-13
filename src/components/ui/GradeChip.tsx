import { cn } from "@/lib/cn";
import { GRADE_CHIP_CLASSES, formatGrade, gradeStep, gradeTier } from "@/lib/grades";

type Size = "sm" | "md" | "lg";

const SIZES: Record<Size, string> = {
  sm: "h-5 min-w-7 px-1 text-xs",
  md: "h-6 min-w-9 px-1.5 text-sm",
  lg: "h-10 min-w-14 px-2 text-2xl font-display",
};

/** Shows a 1–10 grade on the shared color scale. `null` renders an ungraded placeholder. */
export function GradeChip({
  value,
  size = "sm",
  showLabel = false,
  precision,
  className,
}: {
  value: number | null | undefined;
  size?: Size;
  showLabel?: boolean;
  /** Fixed decimals (see formatGrade). */
  precision?: number;
  className?: string;
}) {
  if (value == null) {
    return (
      <span
        className={cn(
          "inline-flex items-center justify-center rounded border border-dashed border-line-strong text-fg-subtle",
          SIZES[size],
          className,
        )}
        aria-label="Not graded"
        title="Not graded"
      >
        –
      </span>
    );
  }

  const tier = gradeTier(value);
  const label = `Grade ${formatGrade(value, precision)} of 10, ${tier.label}`;

  return (
    <span className={cn("inline-flex items-center gap-1.5", className)}>
      <span
        className={cn(
          "inline-flex items-center justify-center rounded font-semibold text-fg-inverse tabular-nums",
          GRADE_CHIP_CLASSES[gradeStep(value)],
          SIZES[size],
        )}
        role="img"
        aria-label={label}
        title={label}
      >
        {formatGrade(value, precision)}
      </span>
      {showLabel && <span className="text-xs text-fg-muted">{tier.label}</span>}
    </span>
  );
}
