import mongoose, { type ClientSession, type Types } from "mongoose";
import { ApiError } from "@/lib/api/errors";
import { AUDIT_ACTIONS, AUDIT_TARGETS, type AuditAction } from "@/lib/audit/actions";
import { connectDB } from "@/lib/db/connect";
import { skillsFor } from "@/lib/reports/config";
import { consensusGrade, invalidSkillKeys } from "@/lib/reports/grades";
import type {
  CreateReportInput,
  ReportContent,
  TransitionInput,
  UpdateReportInput,
} from "@/lib/reports/schemas";
import { REPORT_ACTIONS, REPORT_STATUSES, type ReportStatus } from "@/lib/reports/status";
import { canViewReport, type Viewer } from "@/lib/reports/visibility";
import { decide, type Decision, type WorkflowAction } from "@/lib/reports/workflow";
import type { Sport } from "@/lib/sport";
import { AuditLog } from "@/models/AuditLog";
import { Player } from "@/models/Player";
import { Report } from "@/models/Report";
import { ReportRevision } from "@/models/ReportRevision";

/**
 * Write side of reports. Each change saves the report, a revision snapshot and (for
 * workflow transitions) an audit entry in ONE transaction: either all of them are
 * written or none are. Called only from API routes, after withApi has authenticated the
 * user and checked the route's permission; the workflow rules here are the second gate.
 */

type ReportDocument = InstanceType<typeof Report>;

const AUDIT_FOR: Record<Exclude<WorkflowAction, "edit">, AuditAction> = {
  submit: AUDIT_ACTIONS.REPORT_SUBMIT,
  approve: AUDIT_ACTIONS.REPORT_APPROVE,
  reject: AUDIT_ACTIONS.REPORT_REJECT,
  revise: AUDIT_ACTIONS.REPORT_REVISE,
};

/** Turns a workflow denial into the API's error shape. */
export function decisionError(decision: Extract<Decision, { ok: false }>): ApiError {
  switch (decision.reason) {
    case "FORBIDDEN":
    case "NOT_AUTHOR":
    case "SELF_REVIEW":
      return new ApiError("FORBIDDEN", decision.message);
    case "INVALID_STATE":
      return new ApiError("CONFLICT", decision.message);
    case "INCOMPLETE":
      return new ApiError("VALIDATION_ERROR", decision.message, {
        details: { formErrors: decision.issues ?? [], fieldErrors: {} },
      });
    case "COMMENT_REQUIRED":
      return new ApiError("VALIDATION_ERROR", decision.message, {
        details: { formErrors: [], fieldErrors: { comment: [decision.message] } },
      });
  }
}

function staleVersion(): ApiError {
  return new ApiError(
    "CONFLICT",
    "This report changed since you opened it. Reload to see the latest version.",
  );
}

/** Loads a report the actor can see. Hidden reports are a 404, same as missing ones. */
async function loadVisibleReport(actor: Viewer, id: string): Promise<ReportDocument> {
  await connectDB();
  const report = await Report.findById(id);
  if (
    !report ||
    !canViewReport(actor, { authorId: String(report.author), status: report.status })
  ) {
    throw new ApiError("NOT_FOUND", "Report not found");
  }
  return report;
}

/** Checks skill keys and the comparison player against the report's player. */
async function validateContent(
  content: ReportContent,
  player: { id: string; sport: Sport; position: string },
): Promise<void> {
  const fieldErrors: Record<string, string[]> = {};
  const bad = invalidSkillKeys(skillsFor(player.sport, player.position), content.skills);
  if (bad.length) fieldErrors.skills = [`Unknown skills for ${player.position}: ${bad.join(", ")}`];

  if (content.comparisonPlayerId) {
    if (content.comparisonPlayerId === player.id) {
      fieldErrors.comparisonPlayerId = ["Pick a different player to compare with"];
    } else {
      const comp = await Player.findById(content.comparisonPlayerId).select("sport").lean();
      if (!comp) fieldErrors.comparisonPlayerId = ["Comparison player not found"];
      else if (comp.sport !== player.sport) {
        fieldErrors.comparisonPlayerId = ["Compare with a player from the same sport"];
      }
    }
  }
  if (Object.keys(fieldErrors).length) {
    throw new ApiError("VALIDATION_ERROR", "Invalid report", {
      details: { formErrors: [], fieldErrors },
    });
  }
}

function applyContent(report: ReportDocument, content: ReportContent): void {
  report.set({
    skills: content.skills,
    strengths: content.strengths,
    weaknesses: content.weaknesses,
    summary: content.summary,
    comparisonPlayer: content.comparisonPlayerId,
    comparisonNote: content.comparisonNote,
  });
}

async function writeRevision(
  report: ReportDocument,
  action: (typeof REPORT_ACTIONS)[keyof typeof REPORT_ACTIONS],
  actor: Viewer,
  fromStatus: ReportStatus | null,
  session: ClientSession,
  comment = "",
): Promise<void> {
  await ReportRevision.create(
    [
      {
        report: report._id,
        version: report.version,
        action,
        actor: actor.id,
        fromStatus,
        toStatus: report.status,
        comment,
        snapshot: {
          skills: report.skills.map((s) => ({ key: s.key, grade: s.grade })),
          overall: report.overall,
          strengths: report.strengths,
          weaknesses: report.weaknesses,
          summary: report.summary,
          comparisonPlayer: report.comparisonPlayer,
          comparisonNote: report.comparisonNote,
        },
      },
    ],
    { session },
  );
}

/**
 * Recalculates a player's consensus grade from their approved reports (inside the
 * transaction, so it includes the approval being made).
 */
async function recalculateConsensus(
  playerId: Types.ObjectId,
  session: ClientSession,
): Promise<{ before: number | null; after: number | null }> {
  const player = await Player.findById(playerId).select("grade baselineGrade").session(session);
  if (!player) return { before: null, after: null };
  const approved = await Report.find({ player: playerId, status: REPORT_STATUSES.APPROVED })
    .select("overall")
    .session(session)
    .lean();
  const before = player.grade ?? null;
  const after = consensusGrade(
    approved.flatMap((r) => (typeof r.overall === "number" ? [r.overall] : [])),
    player.baselineGrade ?? null,
  );
  if (after !== before) {
    // updateOne skips the save hooks (search tokens don't change).
    await Player.updateOne({ _id: player._id }, { $set: { grade: after } }, { session });
  }
  return { before, after };
}

// ---- Public API ----------------------------------------------------------------------

export async function createReport(actor: Viewer, input: CreateReportInput): Promise<string> {
  await connectDB();
  const player = await Player.findById(input.playerId)
    .select("sport position firstName lastName")
    .lean();
  if (!player) throw new ApiError("NOT_FOUND", "Player not found");
  const sport = player.sport as Sport;
  await validateContent(input, { id: input.playerId, sport, position: player.position });

  let id = "";
  await mongoose.connection.transaction(async (session) => {
    const report = new Report({
      player: player._id,
      playerName: `${player.firstName} ${player.lastName}`,
      sport,
      position: player.position,
      author: actor.id,
      status: REPORT_STATUSES.DRAFT,
    });
    applyContent(report, input);
    await report.save({ session });
    await writeRevision(report, REPORT_ACTIONS.CREATE, actor, null, session);
    id = String(report._id);
  });
  return id;
}

export async function updateReport(
  actor: Viewer,
  id: string,
  input: UpdateReportInput,
): Promise<void> {
  const report = await loadVisibleReport(actor, id);
  const decision = decide(REPORT_ACTIONS.EDIT, actor, toWorkflowReport(report));
  if (!decision.ok) throw decisionError(decision);
  if (report.version !== input.version) throw staleVersion();
  await validateContent(input, {
    id: String(report.player),
    sport: report.sport,
    position: report.position,
  });

  await mongoose.connection.transaction(async (session) => {
    applyContent(report, input);
    // Saving unchanged content is a no-op: no new version, no revision.
    if (!report.isModified()) return;
    await report.save({ session });
    await writeRevision(report, REPORT_ACTIONS.EDIT, actor, REPORT_STATUSES.DRAFT, session);
  });
}

export async function transitionReport(
  actor: Viewer & { role: Parameters<typeof decide>[1]["role"] },
  id: string,
  action: Exclude<WorkflowAction, "edit">,
  input: TransitionInput,
): Promise<void> {
  const report = await loadVisibleReport(actor, id);
  const decision = decide(action, actor, toWorkflowReport(report), { comment: input.comment });
  if (!decision.ok) throw decisionError(decision);
  if (report.version !== input.version) throw staleVersion();

  const comment = input.comment?.trim() ?? "";
  const fromStatus = report.status;

  // mongoose's transaction() retries on transient errors and resets the document's
  // in-memory changes between attempts, so the callback is safe to run more than once.
  await mongoose.connection.transaction(async (session) => {
    const now = new Date();
    report.status = decision.to;
    if (action === REPORT_ACTIONS.SUBMIT) report.submittedAt = now;
    if (action === REPORT_ACTIONS.APPROVE || action === REPORT_ACTIONS.REJECT) {
      report.set("review", { reviewer: actor.id, decision: decision.to, comment, decidedAt: now });
    }
    await report.save({ session });
    await writeRevision(report, action, actor, fromStatus, session, comment);

    const consensus =
      action === REPORT_ACTIONS.APPROVE
        ? await recalculateConsensus(report.player, session)
        : { before: null, after: null };

    await AuditLog.create(
      [
        {
          action: AUDIT_FOR[action],
          actor: actor.id,
          actorRole: actor.role,
          targetType: AUDIT_TARGETS.REPORT,
          target: report._id,
          player: report.player,
          fromStatus,
          toStatus: decision.to,
          comment,
          consensusBefore: consensus.before,
          consensusAfter: consensus.after,
        },
      ],
      { session },
    );
  });
}

function toWorkflowReport(report: ReportDocument) {
  return {
    authorId: String(report.author),
    status: report.status,
    sport: report.sport,
    position: report.position,
    skills: report.skills.map((s) => ({ key: s.key, grade: s.grade })),
    strengths: report.strengths,
    weaknesses: report.weaknesses,
    summary: report.summary,
  };
}
