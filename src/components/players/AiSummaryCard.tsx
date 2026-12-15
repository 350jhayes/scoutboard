"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import type { PlayerAiSummary, SummaryState } from "@/lib/ai/service";
import { apiSend, errorMessage } from "@/lib/api/client";
import { formatAgo } from "@/lib/dates";

const CONFIDENCE_TONE = { low: "warning", medium: "info", high: "success" } as const;

/**
 * AI briefing that combines a player's approved reports. Rendered only when AI is set up.
 * The text is shown as plain text (never HTML), and labelled as AI-generated.
 */
export function AiSummaryCard({
  playerId,
  initial,
  canGenerate,
  now,
}: {
  playerId: string;
  initial: SummaryState;
  canGenerate: boolean;
  /** Server render time, for relative dates that hydrate identically. */
  now: string;
}) {
  const [summary, setSummary] = useState<PlayerAiSummary | null>(initial.summary);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const count = initial.approvedCount;

  async function generate() {
    setPending(true);
    setError(null);
    try {
      setSummary(await apiSend<PlayerAiSummary>("POST", `/api/players/${playerId}/summary`));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  const reportsLabel = `${count} approved report${count === 1 ? "" : "s"}`;
  const action =
    canGenerate && count > 0 && !summary ? (
      <Button size="sm" variant="primary" onClick={generate} loading={pending} disabled={pending}>
        {pending ? "Summarizing…" : "Summarize reports"}
      </Button>
    ) : undefined;

  return (
    <Card role="region" aria-label="AI briefing" aria-busy={pending}>
      <CardHeader
        title={
          <span className="inline-flex items-center gap-2">
            AI briefing <Badge tone="accent">AI</Badge>
          </span>
        }
        description={
          count === 0
            ? "Available once a report on this player is approved."
            : summary
              ? `Generated from ${summary.reportCount} approved report${summary.reportCount === 1 ? "" : "s"}`
              : `Combine ${reportsLabel} into one briefing`
        }
        actions={action}
      />
      {(pending || summary || error) && (
        <CardBody className="space-y-3">
          {pending && (
            <div className="space-y-2" aria-hidden="true">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-4/5" />
              <Skeleton className="h-4 w-3/5" />
            </div>
          )}
          <p role="status" className="sr-only">
            {pending ? "Summarizing reports…" : summary ? "AI briefing ready." : ""}
          </p>
          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
          {summary && !pending && <SummaryBody summary={summary} now={now} />}
        </CardBody>
      )}
    </Card>
  );
}

function SummaryBody({ summary, now }: { summary: PlayerAiSummary; now: string }) {
  return (
    <>
      <p className="text-sm text-fg">{summary.verdict}</p>
      <div className="grid gap-3 md:grid-cols-3">
        <SummaryList title="Strengths" items={summary.strengths} />
        <SummaryList title="Concerns" items={summary.concerns} />
        <SummaryList
          title="Where scouts disagree"
          items={summary.disagreements}
          empty="Scouts broadly agree."
        />
      </div>
      <p className="flex flex-wrap items-center gap-2 border-t border-line pt-3 text-xs text-fg-subtle">
        <span>
          Confidence: <Badge tone={CONFIDENCE_TONE[summary.confidence]}>{summary.confidence}</Badge>
        </span>
        <span aria-hidden="true">·</span>
        <span>Generated {formatAgo(summary.generatedAt, now)}</span>
        <span aria-hidden="true">·</span>
        <span>AI can make mistakes. Check the reports before relying on it.</span>
      </p>
    </>
  );
}

function SummaryList({ title, items, empty }: { title: string; items: string[]; empty?: string }) {
  return (
    <div>
      <h3 className="font-display text-xs font-semibold tracking-wide text-fg-muted uppercase">
        {title}
      </h3>
      {items.length > 0 ? (
        <ul className="mt-1 space-y-1 text-sm text-fg">
          {items.map((item) => (
            <li key={item} className="flex gap-2">
              <span aria-hidden="true" className="text-fg-subtle">
                –
              </span>
              <span>{item}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-1 text-sm text-fg-subtle">{empty ?? "None noted."}</p>
      )}
    </div>
  );
}
