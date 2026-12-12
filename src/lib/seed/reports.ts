import { createHash } from "node:crypto";
import { Types } from "mongoose";
import { AUDIT_ACTIONS, AUDIT_TARGETS, type AuditAction } from "@/lib/audit/actions";
import { type Role } from "@/lib/auth/roles";
import { connectDB } from "@/lib/db/connect";
import { gradeTier } from "@/lib/grades";
import { positionDef } from "@/lib/players/config";
import { REPORT_LIMITS, skillsFor } from "@/lib/reports/config";
import { consensusGrade, overallGrade, type SkillGrade } from "@/lib/reports/grades";
import {
  REPORT_ACTIONS,
  REPORT_STATUSES,
  type ReportAction,
  type ReportStatus,
} from "@/lib/reports/status";
import {
  APPROVAL_COMMENTS,
  COMPARISON_NOTES,
  PROJECTION_SENTENCES,
  REJECTION_COMMENTS,
  SKILL_PHRASES,
} from "@/lib/seed/report-catalog";
import type { SeedPlayer } from "@/lib/seed/players";
import { clamp, createRandom, type Random } from "@/lib/seed/random";
import { SPORTS } from "@/lib/sport";
import { AuditLog } from "@/models/AuditLog";
import { Player } from "@/models/Player";
import { Report } from "@/models/Report";
import { ReportRevision } from "@/models/ReportRevision";

/**
 * Deterministic synthetic scouting reports (~40) in every workflow state, each with a
 * consistent revision history and audit trail, as if they'd gone through the real API.
 * Generation is pure (authors are keys, resolved to user ids at insert time), so tests
 * can predict the data, including the consensus grades approvals produce.
 */

export const REPORT_SEED = 4040;

/** Seeded authors and reviewers, resolved to users by seedReports(). */
export const SEED_AUTHORS = ["demoScout", "demoAnalyst", "staffScoutA", "staffScoutB"] as const;
export const SEED_REVIEWERS = ["demoGm", "demoAdmin"] as const;
export type SeedUserKey = (typeof SEED_AUTHORS)[number] | (typeof SEED_REVIEWERS)[number];

type Scenario = "draft" | "pending" | "resubmitted" | "approved" | "rejected";

/** How many reports of each kind each author has. 40 in total. */
const PLAN: Record<(typeof SEED_AUTHORS)[number], Partial<Record<Scenario, number>>> = {
  demoScout: { draft: 3, pending: 1, resubmitted: 1, approved: 4, rejected: 2 },
  demoAnalyst: { draft: 1, pending: 1, resubmitted: 1, approved: 3, rejected: 1 },
  staffScoutA: { draft: 1, pending: 2, approved: 7, rejected: 2 },
  staffScoutB: { pending: 2, approved: 7, rejected: 1 },
};

type Content = {
  skills: SkillGrade[];
  strengths: string[];
  weaknesses: string[];
  summary: string;
  comparisonPlayer: Types.ObjectId | null;
  comparisonNote: string;
};

export type SeedRevision = {
  _id: Types.ObjectId;
  report: Types.ObjectId;
  version: number;
  action: ReportAction;
  actor: SeedUserKey;
  fromStatus: ReportStatus | null;
  toStatus: ReportStatus;
  comment: string;
  createdAt: Date;
  snapshot: Content & { overall: number | null };
};

export type SeedAudit = {
  _id: Types.ObjectId;
  action: AuditAction;
  actor: SeedUserKey;
  target: Types.ObjectId;
  player: Types.ObjectId;
  fromStatus: ReportStatus;
  toStatus: ReportStatus;
  comment: string;
  consensusBefore: number | null;
  consensusAfter: number | null;
  createdAt: Date;
};

export type SeedReport = Content & {
  _id: Types.ObjectId;
  player: Types.ObjectId;
  playerName: string;
  sport: SeedPlayer["sport"];
  position: string;
  author: SeedUserKey;
  status: ReportStatus;
  overall: number | null;
  version: number;
  review: {
    reviewer: SeedUserKey;
    decision: ReportStatus;
    comment: string;
    decidedAt: Date;
  } | null;
  submittedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type SeedReportData = {
  reports: SeedReport[];
  revisions: SeedRevision[];
  audits: SeedAudit[];
  /** Final consensus grade for every player that has an approved report. */
  grades: Map<string, number>;
};

function stableId(key: string): Types.ObjectId {
  return new Types.ObjectId(createHash("sha1").update(key).digest("hex").slice(0, 24));
}

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

function gradeSkills(player: SeedPlayer, bias: number, rng: Random): SkillGrade[] {
  return skillsFor(player.sport, player.position).map((def) => ({
    key: def.key,
    grade: Math.round(clamp(player.baselineGrade + bias + 0.7 * rng.gaussian(), 1, 10)),
  }));
}

function writeContent(
  player: SeedPlayer,
  skills: SkillGrade[],
  rng: Random,
): Omit<Content, "comparisonPlayer" | "comparisonNote"> {
  const ranked = [...skills].sort((a, b) => b.grade - a.grade);
  const strengths = ranked.slice(0, rng.int(2, 3)).map((s) => SKILL_PHRASES[s.key]!.strength);
  const weaknesses = ranked
    .slice(-rng.int(1, 2))
    .reverse()
    .map((s) => SKILL_PHRASES[s.key]!.weakness);
  const overall =
    overallGrade(skillsFor(player.sport, player.position), skills) ?? player.baselineGrade;
  const tier = gradeTier(overall);
  const positionLabel =
    positionDef(player.sport, player.position)?.label.toLowerCase() ?? player.position;
  const summary = [
    `${player.firstName} ${player.lastName} grades out as ${/^[aeiou]/i.test(tier.label) ? "an" : "a"} ${tier.label.toLowerCase()}-level ${positionLabel}.`,
    `${strengths[0]}.`,
    `The concern: ${weaknesses[0]!.charAt(0).toLowerCase()}${weaknesses[0]!.slice(1)}.`,
    rng.pick(PROJECTION_SENTENCES[tier.key]),
  ].join(" ");
  return { skills, strengths, weaknesses, summary };
}

/** An earlier draft of the same report: a couple of grades off by one, a shorter summary. */
function earlierDraft(content: Content, rng: Random): Content {
  const skills = content.skills.map((s) =>
    rng.chance(0.35) ? { ...s, grade: clamp(s.grade + (rng.chance(0.5) ? 1 : -1), 1, 10) } : s,
  );
  return {
    ...content,
    skills,
    strengths: content.strengths.slice(0, Math.max(1, content.strengths.length - 1)),
    summary: content.summary.split(". ").slice(0, 2).join(". ") + ".",
  };
}

/** Leaves a draft unfinished: a skill or two ungraded and a short summary. */
function unfinished(content: Content, rng: Random): Content {
  return {
    ...content,
    skills: content.skills.slice(0, content.skills.length - rng.int(1, 2)),
    weaknesses: [],
    summary: content.summary.slice(0, REPORT_LIMITS.summaryMinToSubmit - 5).trimEnd(),
  };
}

const snap = (defsFor: SeedPlayer, c: Content) => ({
  ...c,
  skills: c.skills.map((s) => ({ ...s })),
  overall: overallGrade(skillsFor(defsFor.sport, defsFor.position), c.skills),
});

/** Pure: same players and seed → same reports, revisions, audit trail and grades. */
export function generateReports(
  players: readonly SeedPlayer[],
  { seed = REPORT_SEED, now = new Date() }: { seed?: number; now?: Date } = {},
): SeedReportData {
  const rng = createRandom(seed);
  const top = (sport: SeedPlayer["sport"], n: number) =>
    [...players]
      .filter((p) => p.sport === sport)
      .sort((a, b) => b.baselineGrade - a.baselineGrade)
      .slice(0, n);
  // Reports cluster on the best prospects, like a real board.
  const candidates = [...top(SPORTS.NFL, 28), ...top(SPORTS.NBA, 14)];

  const reports: SeedReport[] = [];
  const revisions: SeedRevision[] = [];
  const audits: SeedAudit[] = [];
  const taken = new Set<string>();
  let index = 0;

  for (const author of SEED_AUTHORS) {
    const bias = rng.float(-0.4, 0.4, 2); // each scout grades a little high or low
    for (const [scenario, count] of Object.entries(PLAN[author]) as [Scenario, number][]) {
      for (let n = 0; n < count; n++, index++) {
        let player: SeedPlayer;
        do player = rng.pick(candidates);
        while (taken.has(`${author}:${String(player._id)}`));
        taken.add(`${author}:${String(player._id)}`);

        const id = stableId(`report:${index}`);
        const skills = gradeSkills(player, bias, rng);
        // Comparisons are to one of the three closest-graded players at the same position.
        const comp = rng.chance(0.45)
          ? rng.pick(
              players
                .filter(
                  (p) => p.position === player.position && String(p._id) !== String(player._id),
                )
                .sort(
                  (a, b) =>
                    Math.abs(a.baselineGrade - player.baselineGrade) -
                    Math.abs(b.baselineGrade - player.baselineGrade),
                )
                .slice(0, 3),
            )
          : null;
        let content: Content = {
          ...writeContent(player, skills, rng),
          comparisonPlayer: comp?._id ?? null,
          comparisonNote: comp ? rng.pick(COMPARISON_NOTES) : "",
        };
        if (scenario === "draft" && rng.chance(0.6)) content = unfinished(content, rng);

        // Timeline, working back from now so the demo always looks recent.
        const start = new Date(now.getTime() - rng.int(3, 40) * DAY - rng.int(0, 10) * HOUR);
        let t = start.getTime();
        const step = () => new Date((t += rng.int(2, 30) * HOUR));
        let version = 0;
        let status: ReportStatus = REPORT_STATUSES.DRAFT;
        let submittedAt: Date | null = null;
        let review: SeedReport["review"] = null;
        const reviewer = rng.chance(0.75) ? "demoGm" : "demoAdmin";

        const revise = (
          action: ReportAction,
          actor: SeedUserKey,
          to: ReportStatus,
          at: Date,
          c: Content,
          comment = "",
        ) => {
          revisions.push({
            _id: stableId(`revision:${index}:${version}`),
            report: id,
            version,
            action,
            actor,
            fromStatus: action === REPORT_ACTIONS.CREATE ? null : status,
            toStatus: to,
            comment,
            createdAt: at,
            snapshot: snap(player, c),
          });
          const auditAction = {
            submit: AUDIT_ACTIONS.REPORT_SUBMIT,
            approve: AUDIT_ACTIONS.REPORT_APPROVE,
            reject: AUDIT_ACTIONS.REPORT_REJECT,
            revise: AUDIT_ACTIONS.REPORT_REVISE,
          }[action as "submit"];
          if (auditAction) {
            audits.push({
              _id: stableId(`audit:${index}:${version}`),
              action: auditAction,
              actor,
              target: id,
              player: player._id,
              fromStatus: status,
              toStatus: to,
              comment,
              consensusBefore: null,
              consensusAfter: null,
              createdAt: at,
            });
          }
          status = to;
          version++;
        };

        const hasEdit = scenario !== "draft" ? rng.chance(0.5) : rng.chance(0.4);
        const first = hasEdit ? earlierDraft(content, rng) : content;
        revise(REPORT_ACTIONS.CREATE, author, REPORT_STATUSES.DRAFT, new Date(t), first);
        if (hasEdit) revise(REPORT_ACTIONS.EDIT, author, REPORT_STATUSES.DRAFT, step(), content);

        if (scenario !== "draft") {
          submittedAt = step();
          revise(REPORT_ACTIONS.SUBMIT, author, REPORT_STATUSES.PENDING, submittedAt, content);
        }
        if (scenario === "rejected" || scenario === "resubmitted") {
          const at = step();
          const comment = rng.pick(REJECTION_COMMENTS);
          review = { reviewer, decision: REPORT_STATUSES.REJECTED, comment, decidedAt: at };
          revise(REPORT_ACTIONS.REJECT, reviewer, REPORT_STATUSES.REJECTED, at, content, comment);
        }
        if (scenario === "resubmitted") {
          revise(REPORT_ACTIONS.REVISE, author, REPORT_STATUSES.DRAFT, step(), content);
          content = {
            ...content,
            summary: `${content.summary} Rewatched the conference tape to confirm.`,
          };
          revise(REPORT_ACTIONS.EDIT, author, REPORT_STATUSES.DRAFT, step(), content);
          submittedAt = step();
          revise(REPORT_ACTIONS.SUBMIT, author, REPORT_STATUSES.PENDING, submittedAt, content);
        }
        if (scenario === "approved") {
          const at = step();
          const comment = rng.pick(APPROVAL_COMMENTS);
          review = { reviewer, decision: REPORT_STATUSES.APPROVED, comment, decidedAt: at };
          revise(REPORT_ACTIONS.APPROVE, reviewer, REPORT_STATUSES.APPROVED, at, content, comment);
        }

        reports.push({
          _id: id,
          player: player._id,
          playerName: `${player.firstName} ${player.lastName}`,
          sport: player.sport,
          position: player.position,
          author,
          status,
          ...content,
          overall: overallGrade(skillsFor(player.sport, player.position), content.skills),
          version: version - 1,
          review,
          submittedAt,
          createdAt: start,
          updatedAt: new Date(t),
        });
      }
    }
  }

  // Replay approvals in time order to fill in the consensus change each one caused.
  const byId = new Map(players.map((p) => [String(p._id), p]));
  const approvedSoFar = new Map<string, number[]>();
  const grades = new Map<string, number>();
  const reportOverall = new Map(reports.map((r) => [String(r._id), r.overall]));
  for (const audit of [...audits].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())) {
    if (audit.action !== AUDIT_ACTIONS.REPORT_APPROVE) continue;
    const playerId = String(audit.player);
    const baseline = byId.get(playerId)!.baselineGrade;
    const list = approvedSoFar.get(playerId) ?? [];
    audit.consensusBefore = consensusGrade(list, baseline);
    list.push(reportOverall.get(String(audit.target))!);
    approvedSoFar.set(playerId, list);
    audit.consensusAfter = consensusGrade(list, baseline);
    grades.set(playerId, audit.consensusAfter!);
  }

  return { reports, revisions, audits, grades };
}

/** Each player's grade after seeding: the consensus where reports were approved. */
export function seededGrade(player: SeedPlayer, data: Pick<SeedReportData, "grades">): number {
  return data.grades.get(String(player._id)) ?? player.baselineGrade;
}

/**
 * Replaces all reports, revisions and audit entries and applies the consensus grades.
 * Documents are validated by their models, then inserted through the raw driver so the
 * historical dates and versions are kept (and the append-only audit log can be reset).
 */
export async function seedReports(
  players: readonly SeedPlayer[],
  users: Record<SeedUserKey, { id: string; role: Role }>,
): Promise<number> {
  await connectDB();
  await Promise.all([Report.syncIndexes(), ReportRevision.syncIndexes(), AuditLog.syncIndexes()]);
  const data = generateReports(players);
  const uid = (key: SeedUserKey) => new Types.ObjectId(users[key].id);

  const reportDocs = data.reports.map((r) => ({
    ...r,
    author: uid(r.author),
    review: r.review ? { ...r.review, reviewer: uid(r.review.reviewer) } : null,
  }));
  const revisionDocs = data.revisions.map((r) => ({ ...r, actor: uid(r.actor) }));
  const auditDocs = data.audits.map((a) => ({
    ...a,
    actor: uid(a.actor),
    actorRole: users[a.actor].role,
    targetType: AUDIT_TARGETS.REPORT,
  }));

  // Validate with the real schemas (enums, limits, skill keys) before writing.
  await Promise.all([
    ...reportDocs.map((d) => new Report(d).validate()),
    ...revisionDocs.map((d) => new ReportRevision(d).validate()),
    ...auditDocs.map((d) => new AuditLog(d).validate()),
  ]);

  await Promise.all([
    Report.collection.deleteMany({}),
    ReportRevision.collection.deleteMany({}),
    AuditLog.collection.deleteMany({}),
  ]);
  await Report.collection.insertMany(reportDocs);
  await ReportRevision.collection.insertMany(revisionDocs);
  await AuditLog.collection.insertMany(auditDocs);

  await Player.bulkWrite(
    [...data.grades].map(([id, grade]) => ({
      updateOne: { filter: { _id: new Types.ObjectId(id) }, update: { $set: { grade } } },
    })),
  );
  return data.reports.length;
}
