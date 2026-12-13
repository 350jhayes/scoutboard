"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { FormField, Textarea } from "@/components/ui/Input";
import { ApiClientError, apiSend } from "@/lib/api/client";
import { REPORT_LIMITS } from "@/lib/reports/config";
import type { WorkflowAction } from "@/lib/reports/workflow";

type ReviewAction = "approve" | "reject";

const COPY: Record<ReviewAction, { title: string; confirm: string; label: string; hint: string }> =
  {
    approve: {
      title: "Approve report",
      confirm: "Approve",
      label: "Comment (optional)",
      hint: "Approving updates the player's consensus grade. This is recorded in the audit log.",
    },
    reject: {
      title: "Reject report",
      confirm: "Reject",
      label: "Reason",
      hint: "The author sees this and can revise and resubmit. This is recorded in the audit log.",
    },
  };

const reviewSchema = (action: ReviewAction) =>
  z.object({
    comment:
      action === "reject"
        ? z
            .string()
            .trim()
            .min(
              REPORT_LIMITS.reviewCommentMin,
              `At least ${REPORT_LIMITS.reviewCommentMin} characters`,
            )
            .max(REPORT_LIMITS.reviewCommentMax)
        : z.string().trim().max(REPORT_LIMITS.reviewCommentMax),
  });

function messageOf(err: unknown): string {
  if (err instanceof ApiClientError) {
    return [err.message, ...err.formErrors].join(" ");
  }
  return "Something went wrong. Please try again.";
}

/**
 * The workflow buttons a user is allowed (server-computed `actions`). The server enforces
 * the same rules again on every request; this only decides what to show.
 */
export function ReportActionsClient({
  reportId,
  version,
  actions,
  submitBlockers,
}: {
  reportId: string;
  version: number;
  actions: WorkflowAction[];
  /** Why a draft can't be submitted yet (empty = ready). */
  submitBlockers: string[];
}) {
  const router = useRouter();
  const [pending, setPending] = useState<WorkflowAction | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<ReviewAction | null>(null);

  async function send(action: Exclude<WorkflowAction, "edit">, comment?: string): Promise<boolean> {
    setPending(action);
    setError(null);
    try {
      await apiSend("POST", `/api/reports/${reportId}/${action}`, { version, comment });
      router.refresh();
      return true;
    } catch (err) {
      setError(messageOf(err));
      return false;
    } finally {
      setPending(null);
    }
  }

  if (actions.length === 0) return null;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {actions.includes("edit") && (
          <Link href={`/reports/${reportId}/edit` as Route} className={buttonClasses("secondary")}>
            Edit
          </Link>
        )}
        {actions.includes("submit") && (
          <Button
            variant="primary"
            loading={pending === "submit"}
            disabled={pending !== null || submitBlockers.length > 0}
            title={submitBlockers.length ? submitBlockers.join(". ") : undefined}
            onClick={() => void send("submit")}
          >
            Submit for review
          </Button>
        )}
        {actions.includes("revise") && (
          <Button
            variant="primary"
            loading={pending === "revise"}
            disabled={pending !== null}
            onClick={() => void send("revise")}
          >
            Revise and resubmit
          </Button>
        )}
        {actions.includes("approve") && (
          <Button
            variant="primary"
            disabled={pending !== null}
            onClick={() => setDialog("approve")}
          >
            Approve
          </Button>
        )}
        {actions.includes("reject") && (
          <Button variant="danger" disabled={pending !== null} onClick={() => setDialog("reject")}>
            Reject
          </Button>
        )}
      </div>
      {actions.includes("submit") && submitBlockers.length > 0 && (
        <p className="text-xs text-fg-muted">To submit: {submitBlockers.join(" · ")}</p>
      )}
      {error && !dialog && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      {dialog && (
        <ReviewDialog
          action={dialog}
          pending={pending === dialog}
          error={error}
          onClose={() => {
            setDialog(null);
            setError(null);
          }}
          onConfirm={async (comment) => {
            if (await send(dialog, comment)) setDialog(null);
          }}
        />
      )}
    </div>
  );
}

function ReviewDialog({
  action,
  pending,
  error,
  onClose,
  onConfirm,
}: {
  action: ReviewAction;
  pending: boolean;
  error: string | null;
  onClose: () => void;
  onConfirm: (comment: string) => Promise<void>;
}) {
  const copy = COPY[action];
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<{ comment: string }>({
    resolver: zodResolver(reviewSchema(action)),
    defaultValues: { comment: "" },
  });

  return (
    <Dialog open onClose={onClose} label={copy.title} className="w-[min(28rem,92vw)]">
      <form
        onSubmit={handleSubmit(({ comment }) => onConfirm(comment))}
        noValidate
        className="space-y-4 p-5"
      >
        <h2 className="text-lg text-fg">{copy.title}</h2>
        <FormField label={copy.label} error={errors.comment?.message} hint={copy.hint}>
          {(field) => (
            <Textarea
              {...field}
              data-autofocus
              rows={4}
              maxLength={REPORT_LIMITS.reviewCommentMax}
              {...register("comment")}
            />
          )}
        </FormField>
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant={action === "reject" ? "danger" : "primary"}
            loading={pending}
          >
            {copy.confirm}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
