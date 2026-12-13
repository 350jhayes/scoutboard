"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { PlayerPickerDialog } from "@/components/players/PlayerPickerDialog";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { GradeChip } from "@/components/ui/GradeChip";
import { GradePicker } from "@/components/ui/GradePicker";
import { FormField, Input, Textarea } from "@/components/ui/Input";
import { ApiClientError, apiSend } from "@/lib/api/client";
import { CONSENSUS_PRECISION, gradeTier } from "@/lib/grades";
import { fullName } from "@/lib/players/format";
import { REPORT_LIMITS, skillsFor } from "@/lib/reports/config";
import { overallGrade, type SkillGrade } from "@/lib/reports/grades";
import type { ReportDetail, ReportPlayerSummary } from "@/lib/reports/queries";
import type { ReportContent } from "@/lib/reports/schemas";
import { submitIssues } from "@/lib/reports/workflow";

const L = REPORT_LIMITS;

const listItem = z.object({
  value: z.string().max(L.listItemLength, `At most ${L.listItemLength} characters`),
});
const formSchema = z.object({
  skills: z.record(z.string(), z.number().int().nullable()),
  strengths: z.array(listItem).max(L.listItems),
  weaknesses: z.array(listItem).max(L.listItems),
  summary: z.string().max(L.summaryMax, `At most ${L.summaryMax} characters`),
  comparisonNote: z.string().max(L.comparisonNoteMax, `At most ${L.comparisonNoteMax} characters`),
});
type FormValues = z.infer<typeof formSchema>;

type Comparison = { id: string; name: string; position: string; schoolAbbr: string };
type Pending = "save" | "submit" | null;

function toContent(values: FormValues, comparison: Comparison | null): ReportContent {
  const clean = (items: { value: string }[]) => items.map((i) => i.value.trim()).filter(Boolean);
  return {
    skills: Object.entries(values.skills).flatMap(([key, grade]) =>
      grade == null ? [] : [{ key, grade }],
    ),
    strengths: clean(values.strengths),
    weaknesses: clean(values.weaknesses),
    summary: values.summary.trim(),
    comparisonPlayerId: comparison?.id ?? null,
    comparisonNote: values.comparisonNote.trim(),
  };
}

/**
 * Create or edit a draft report. "Save draft" keeps it private; "Save & submit" saves
 * and sends it for review in one go. The overall grade and the submit checklist update
 * live, using the same functions the server enforces.
 */
export function ReportForm({
  player,
  report,
}: {
  player: ReportPlayerSummary;
  /** The draft being edited; omit to create a new report. */
  report?: ReportDetail;
}) {
  const router = useRouter();
  const defs = skillsFor(player.sport, player.position);
  // After the first successful save, later saves update that report (even in create mode,
  // e.g. when "Save & submit" saved but the submit step failed).
  const saved = useRef<{ id: string; version: number } | null>(
    report ? { id: report.id, version: report.version } : null,
  );
  const [comparison, setComparison] = useState<Comparison | null>(
    report?.comparisonPlayer
      ? {
          id: report.comparisonPlayer.id,
          name: report.comparisonPlayer.name,
          position: report.comparisonPlayer.position,
          schoolAbbr: report.comparisonPlayer.school.abbr,
        }
      : null,
  );
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pending, setPending] = useState<Pending>(null);
  const [error, setError] = useState<{
    message: string;
    items: string[];
    conflict: boolean;
  } | null>(null);

  const {
    control,
    register,
    handleSubmit,
    setError: setFieldError,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      skills: Object.fromEntries(
        defs.map((d) => [d.key, report?.skills.find((s) => s.key === d.key)?.grade ?? null]),
      ),
      strengths: (report?.strengths ?? [""]).map((value) => ({ value })),
      weaknesses: (report?.weaknesses ?? [""]).map((value) => ({ value })),
      summary: report?.summary ?? "",
      comparisonNote: report?.comparisonNote ?? "",
    },
  });
  const strengths = useFieldArray({ control, name: "strengths" });
  const weaknesses = useFieldArray({ control, name: "weaknesses" });

  const values = useWatch({ control }) as FormValues;
  const content = toContent(values, comparison);
  const overall = overallGrade(defs, content.skills as SkillGrade[]);
  const issues = submitIssues({
    ...content,
    authorId: "",
    status: "draft",
    sport: player.sport,
    position: player.position,
  });
  const graded = content.skills.length;

  async function save(values: FormValues): Promise<{ id: string; version: number }> {
    const body = toContent(values, comparison);
    const result = saved.current
      ? await apiSend<ReportDetail>("PATCH", `/api/reports/${saved.current.id}`, {
          ...body,
          version: saved.current.version,
        })
      : await apiSend<ReportDetail>("POST", "/api/reports", { ...body, playerId: player.id });
    saved.current = { id: result.id, version: result.version };
    return saved.current;
  }

  function showError(err: unknown) {
    if (!(err instanceof ApiClientError)) {
      setError({ message: "Something went wrong. Please try again.", items: [], conflict: false });
      return;
    }
    for (const [field, messages] of Object.entries(err.fieldErrors)) {
      if (field === "summary" || field === "comparisonNote") {
        setFieldError(field, { message: messages[0] });
      }
    }
    const fieldMessages = Object.entries(err.fieldErrors)
      .filter(([field]) => field !== "summary" && field !== "comparisonNote")
      .flatMap(([, m]) => m);
    setError({
      message: err.message,
      items: [...err.formErrors, ...fieldMessages],
      conflict: err.code === "CONFLICT",
    });
  }

  const run = (kind: Exclude<Pending, null>) =>
    handleSubmit(async (formValues) => {
      setPending(kind);
      setError(null);
      try {
        const { id, version } = await save(formValues);
        if (kind === "submit") {
          await apiSend("POST", `/api/reports/${id}/submit`, { version });
        }
        router.push(`/reports/${id}` as Route);
        router.refresh();
      } catch (err) {
        showError(err);
      } finally {
        // Always reset, whether the request succeeded, failed or threw.
        setPending(null);
      }
    });

  return (
    <form onSubmit={(e) => void run("save")(e)} noValidate className="grid gap-4 lg:grid-cols-3">
      <div className="space-y-4 lg:col-span-2">
        <Card>
          <CardHeader
            title="Skill grades"
            description={`Whole grades on the 1–10 scale · ${graded} of ${defs.length} graded`}
          />
          <CardBody className="space-y-4">
            {defs.map((def) => (
              <Controller
                key={def.key}
                control={control}
                name={`skills.${def.key}`}
                render={({ field }) => (
                  <GradePicker
                    name={`skill-${def.key}`}
                    label={def.label}
                    description={def.description}
                    value={field.value ?? null}
                    onChange={field.onChange}
                  />
                )}
              />
            ))}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Strengths and weaknesses" description={`Up to ${L.listItems} each`} />
          <CardBody className="grid gap-6 md:grid-cols-2">
            {(
              [
                ["strengths", "Strength", strengths],
                ["weaknesses", "Weakness", weaknesses],
              ] as const
            ).map(([name, noun, array]) => (
              <fieldset key={name} className="space-y-2">
                <legend className="mb-2 text-xs font-medium tracking-wide text-fg-muted uppercase">
                  {name === "strengths" ? "Strengths" : "Weaknesses"}
                </legend>
                {array.fields.map((item, i) => (
                  <div key={item.id} className="flex items-start gap-2">
                    <div className="flex-1">
                      <Input
                        aria-label={`${noun} ${i + 1}`}
                        placeholder={
                          name === "strengths" ? "e.g. Quick release" : "e.g. Locks onto first read"
                        }
                        maxLength={L.listItemLength}
                        aria-invalid={Boolean(errors[name]?.[i]?.value)}
                        {...register(`${name}.${i}.value`)}
                      />
                      {errors[name]?.[i]?.value && (
                        <p className="mt-1 text-xs text-danger">
                          {errors[name]?.[i]?.value?.message}
                        </p>
                      )}
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="mt-1"
                      aria-label={`Remove ${noun.toLowerCase()} ${i + 1}`}
                      onClick={() => array.remove(i)}
                    >
                      Remove
                    </Button>
                  </div>
                ))}
                {array.fields.length < L.listItems && (
                  <Button size="sm" onClick={() => array.append({ value: "" })}>
                    Add {noun.toLowerCase()}
                  </Button>
                )}
              </fieldset>
            ))}
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Summary"
            description="Projection, role and what it would take to get there"
          />
          <CardBody>
            <FormField
              label="Summary"
              error={errors.summary?.message}
              hint={`${values.summary?.length ?? 0} / ${L.summaryMax} · at least ${L.summaryMinToSubmit} to submit`}
            >
              {(field) => (
                <Textarea {...field} rows={6} maxLength={L.summaryMax} {...register("summary")} />
              )}
            </FormField>
          </CardBody>
        </Card>
      </div>

      <div className="space-y-4 lg:sticky lg:top-0 lg:self-start">
        <Card>
          <CardHeader title="Overall" description="Weighted average of the skill grades" />
          <CardBody className="flex items-center gap-4">
            <GradeChip value={overall} size="lg" precision={CONSENSUS_PRECISION} />
            <div className="text-sm">
              <p className="text-fg">
                {overall != null ? gradeTier(overall).label : "Not graded yet"}
              </p>
              <p className="text-xs text-fg-muted">
                Consensus now{" "}
                {player.grade != null ? player.grade.toFixed(CONSENSUS_PRECISION) : "–"}
              </p>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Player comparison"
            description="Optional: a prospect with a similar profile"
          />
          <CardBody className="space-y-3">
            {comparison ? (
              <div className="flex items-center justify-between gap-2 rounded-md border border-line px-3 py-2 text-sm">
                <span className="truncate">
                  <span className="text-fg">{comparison.name}</span>{" "}
                  <span className="text-fg-muted">
                    · {comparison.position} · {comparison.schoolAbbr}
                  </span>
                </span>
                <span className="flex shrink-0 gap-1">
                  <Button variant="ghost" size="sm" onClick={() => setPickerOpen(true)}>
                    Change
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setComparison(null)}>
                    Remove
                  </Button>
                </span>
              </div>
            ) : (
              <Button size="sm" onClick={() => setPickerOpen(true)}>
                Choose a player
              </Button>
            )}
            <FormField label="Comparison note" error={errors.comparisonNote?.message}>
              {(field) => (
                <Input
                  {...field}
                  maxLength={L.comparisonNoteMax}
                  placeholder="What makes them similar?"
                  {...register("comparisonNote")}
                />
              )}
            </FormField>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Ready to submit?" />
          <CardBody className="space-y-3">
            {issues.length === 0 ? (
              <p className="text-sm text-success">Complete. It can go to review.</p>
            ) : (
              <ul className="space-y-1 text-sm text-fg-muted" aria-label="Still needed to submit">
                {issues.map((issue) => (
                  <li key={issue} className="flex gap-2">
                    <span aria-hidden="true" className="text-warning">
                      •
                    </span>
                    {issue}
                  </li>
                ))}
              </ul>
            )}
            {error && (
              <div
                role="alert"
                className="space-y-1 rounded-md border border-danger/40 px-3 py-2 text-sm text-danger"
              >
                <p>{error.message}</p>
                {error.items.length > 0 && (
                  <ul className="list-disc pl-4 text-xs">
                    {error.items.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                )}
                {error.conflict && (
                  <Button size="sm" variant="secondary" onClick={() => router.refresh()}>
                    Reload latest
                  </Button>
                )}
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <Button type="submit" loading={pending === "save"} disabled={pending !== null}>
                Save draft
              </Button>
              <Button
                variant="primary"
                onClick={(e) => void run("submit")(e)}
                loading={pending === "submit"}
                disabled={pending !== null || issues.length > 0}
              >
                Save & submit
              </Button>
            </div>
            <p className="text-xs text-fg-subtle">
              Drafts are only visible to you. Submitted reports go to a GM for review.
            </p>
          </CardBody>
        </Card>
      </div>

      <PlayerPickerDialog
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        title={`Compare ${player.name} with…`}
        sport={player.sport}
        excludeIds={[player.id]}
        onPick={(p) =>
          setComparison({
            id: p.id,
            name: fullName(p),
            position: p.position,
            schoolAbbr: p.schoolAbbr,
          })
        }
      />
    </form>
  );
}
