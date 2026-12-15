import Anthropic from "@anthropic-ai/sdk";
import { isValidObjectId } from "mongoose";
import { aiEnabled, requestSummary } from "@/lib/ai/client";
import { AI_CONFIG, AI_LIMITS } from "@/lib/ai/config";
import {
  buildSummaryPrompt,
  normalizeSummary,
  summarySourceKey,
  type SummaryOutput,
  type SummaryReport,
} from "@/lib/ai/summary";
import { ApiError } from "@/lib/api/errors";
import { checkRateLimit } from "@/lib/api/rate-limit";
import type { Viewer } from "@/lib/reports/visibility";
import { connectDB } from "@/lib/db/connect";
import { CLASS_LABELS } from "@/lib/players/config";
import { getPlayer } from "@/lib/players/queries";
import { REPORT_STATUSES } from "@/lib/reports/status";
import { Player } from "@/models/Player";
import { PlayerSummary, type PlayerSummaryDoc } from "@/models/PlayerSummary";
import { Report } from "@/models/Report";
import { User } from "@/models/User";

/**
 * AI summaries of a player's approved reports. Only approved reports are used, and every
 * role that can open a player can read approved reports, so a summary never reveals a
 * report its reader couldn't see.
 */

export type PlayerAiSummary = SummaryOutput & {
  reportCount: number;
  model: string;
  generatedAt: string;
};

export type SummaryState = {
  /** False when no API key is configured: the UI hides the feature. */
  enabled: boolean;
  /** Approved reports a summary would use (0 means nothing to summarize). */
  approvedCount: number;
  /** The summary of the current approved reports, if one was generated. */
  summary: PlayerAiSummary | null;
};

const SITE_DAILY_POLICY = { limit: AI_LIMITS.sitePerDay, windowMs: 24 * 60 * 60_000 };

/** The most recent approved reports, shaped for the prompt (newest decision first). */
async function approvedReports(playerId: string): Promise<SummaryReport[]> {
  const rows = await Report.find({ player: playerId, status: REPORT_STATUSES.APPROVED })
    .sort({ "review.decidedAt": -1, _id: 1 })
    .limit(AI_CONFIG.maxReports)
    .lean();
  const [authors, comparisons] = await Promise.all([
    User.find({ _id: { $in: rows.map((r) => r.author) } })
      .select("name")
      .lean(),
    Player.find({ _id: { $in: rows.map((r) => r.comparisonPlayer).filter(Boolean) } })
      .select("firstName lastName")
      .lean(),
  ]);
  const authorName = new Map(authors.map((u) => [String(u._id), u.name]));
  const comparisonName = new Map(
    comparisons.map((p) => [String(p._id), `${p.firstName} ${p.lastName}`]),
  );
  return rows.map((r) => ({
    id: String(r._id),
    // versionKey (see models/Report.ts): managed by Mongoose, so not in the inferred type.
    version: (r as unknown as { version: number }).version,
    authorName: authorName.get(String(r.author)) ?? "Former scout",
    overall: r.overall ?? null,
    position: r.position,
    skills: r.skills.map((s) => ({ key: s.key, grade: s.grade })),
    strengths: r.strengths,
    weaknesses: r.weaknesses,
    summary: r.summary,
    comparisonName: r.comparisonPlayer
      ? (comparisonName.get(String(r.comparisonPlayer)) ?? null)
      : null,
    comparisonNote: r.comparisonNote,
    approvedAt: r.review?.decidedAt?.toISOString() ?? null,
  }));
}

function toDto(doc: PlayerSummaryDoc & { createdAt?: Date }): PlayerAiSummary {
  return {
    verdict: doc.verdict,
    strengths: doc.strengths,
    concerns: doc.concerns,
    disagreements: doc.disagreements,
    confidence: doc.confidence as PlayerAiSummary["confidence"],
    reportCount: doc.reportCount,
    model: doc.model,
    generatedAt: (doc.createdAt ?? new Date()).toISOString(),
  };
}

/** What the profile shows: whether AI is on, how many reports, and any current summary. */
export async function getSummaryState(playerId: string): Promise<SummaryState> {
  const enabled = aiEnabled();
  if (!enabled || !isValidObjectId(playerId)) {
    return { enabled, approvedCount: 0, summary: null };
  }
  await connectDB();
  const reports = await approvedReports(playerId);
  if (reports.length === 0) return { enabled, approvedCount: 0, summary: null };
  const cached = await PlayerSummary.findOne({
    player: playerId,
    sourceKey: summarySourceKey(reports),
  }).lean();
  return { enabled, approvedCount: reports.length, summary: cached ? toDto(cached) : null };
}

/**
 * Returns the summary of the player's current approved reports, generating it if needed.
 * A cached summary costs nothing; a new one counts against the site's daily cap.
 */
export async function generateSummary(viewer: Viewer, playerId: string): Promise<PlayerAiSummary> {
  if (!aiEnabled()) throw new ApiError("SERVICE_UNAVAILABLE", "AI summaries aren't set up");
  const player = await getPlayer(playerId);
  if (!player) throw new ApiError("NOT_FOUND", "Player not found");

  const reports = await approvedReports(playerId);
  if (reports.length === 0) {
    throw new ApiError("BAD_REQUEST", "There are no approved reports to summarize yet");
  }
  const sourceKey = summarySourceKey(reports);
  const cached = await PlayerSummary.findOne({ player: playerId, sourceKey }).lean();
  if (cached) return toDto(cached);

  const daily = await checkRateLimit("ai-daily", "site", SITE_DAILY_POLICY);
  if (!daily.allowed) {
    throw new ApiError("RATE_LIMITED", "AI summaries are paused for today. Try again tomorrow.", {
      headers: { "Retry-After": String(daily.retryAfterSeconds) },
    });
  }

  const prompt = buildSummaryPrompt(
    {
      firstName: player.firstName,
      lastName: player.lastName,
      sport: player.sport,
      position: player.position,
      schoolName: player.school.name,
      classYear: CLASS_LABELS[player.classYear],
    },
    reports,
  );

  let result;
  try {
    result = await requestSummary(prompt);
  } catch (error) {
    // Busy, overloaded, rate- or spend-limited, or unreachable: temporary, not our bug.
    // Anything else (a bad key, a malformed request) is rethrown and reported as a 500.
    if (
      error instanceof Anthropic.RateLimitError ||
      error instanceof Anthropic.InternalServerError ||
      error instanceof Anthropic.APIConnectionError
    ) {
      throw new ApiError(
        "SERVICE_UNAVAILABLE",
        "The AI service is busy right now. Try again in a minute.",
      );
    }
    throw error;
  }
  if (!result.ok) {
    throw new ApiError(
      "SERVICE_UNAVAILABLE",
      result.reason === "refused"
        ? "The AI declined to summarize these reports."
        : "The AI's answer was incomplete. Try again.",
    );
  }

  const output = normalizeSummary(result.output);
  try {
    const doc = await PlayerSummary.create({
      player: playerId,
      sourceKey,
      ...output,
      reportCount: reports.length,
      model: result.model,
      requestedBy: viewer.id,
    });
    return toDto(doc.toObject());
  } catch (error) {
    // Someone else generated the same summary at the same moment: use theirs.
    if (typeof error === "object" && error && "code" in error && error.code === 11000) {
      const existing = await PlayerSummary.findOne({ player: playerId, sourceKey }).lean();
      if (existing) return toDto(existing);
    }
    throw error;
  }
}
