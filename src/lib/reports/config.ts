import { positionDef, type StatGroupKey } from "@/lib/players/config";
import type { Sport } from "@/lib/sport";

/**
 * Single source of truth for what a scouting report grades. Each position group has its
 * own skills, each with a weight used to calculate the overall grade (lib/reports/grades).
 * The Report model, Zod schemas, form, report view and seed all read from here.
 */

export type SkillDef = {
  key: string;
  label: string;
  /** Shown under the slider so every scout grades the same thing. */
  description: string;
  /** Relative weight in the overall grade. Weights don't need to sum to 1. */
  weight: number;
};

export const SKILLS: Record<StatGroupKey, readonly SkillDef[]> = {
  qb: [
    { key: "arm", label: "Arm strength", description: "Velocity and distance", weight: 1 },
    {
      key: "accuracy",
      label: "Accuracy",
      description: "Ball placement at all levels",
      weight: 1.5,
    },
    {
      key: "processing",
      label: "Processing",
      description: "Reads, progressions, timing",
      weight: 1.5,
    },
    { key: "pocket", label: "Pocket presence", description: "Feel for pressure, poise", weight: 1 },
    {
      key: "mobility",
      label: "Mobility",
      description: "Extends plays, runs when needed",
      weight: 0.75,
    },
  ],
  rb: [
    { key: "vision", label: "Vision", description: "Finds and hits the right lane", weight: 1.25 },
    { key: "burst", label: "Burst", description: "Acceleration through the hole", weight: 1.25 },
    {
      key: "balance",
      label: "Contact balance",
      description: "Breaks and runs through tackles",
      weight: 1,
    },
    {
      key: "receiving",
      label: "Receiving",
      description: "Routes and hands out of the backfield",
      weight: 0.75,
    },
    { key: "protection", label: "Pass protection", description: "Picks up blitzers", weight: 0.75 },
  ],
  rec: [
    { key: "routes", label: "Route running", description: "Precision, tempo, breaks", weight: 1.5 },
    {
      key: "hands",
      label: "Hands",
      description: "Catch reliability and contested catches",
      weight: 1.25,
    },
    {
      key: "separation",
      label: "Separation",
      description: "Gets open against man and press",
      weight: 1.25,
    },
    { key: "yac", label: "After the catch", description: "Yards after the catch", weight: 1 },
    {
      key: "blocking",
      label: "Blocking",
      description: "Effort and technique as a blocker",
      weight: 0.5,
    },
  ],
  ol: [
    {
      key: "passPro",
      label: "Pass protection",
      description: "Sets, mirrors, recovers",
      weight: 1.5,
    },
    {
      key: "runBlock",
      label: "Run blocking",
      description: "Drive, positioning, finish",
      weight: 1.25,
    },
    { key: "footwork", label: "Footwork", description: "Balance and kick slide", weight: 1 },
    { key: "anchor", label: "Anchor", description: "Holds up against power", weight: 1 },
    {
      key: "awareness",
      label: "Awareness",
      description: "Stunts, blitz pickup, communication",
      weight: 0.75,
    },
  ],
  dl: [
    { key: "getOff", label: "Get-off", description: "First-step quickness", weight: 1.25 },
    {
      key: "handUsage",
      label: "Hand usage",
      description: "Pass-rush moves and counters",
      weight: 1.25,
    },
    { key: "power", label: "Power", description: "Converts speed to power, bull rush", weight: 1 },
    {
      key: "runDefense",
      label: "Run defense",
      description: "Sets the edge, holds the point",
      weight: 1,
    },
    { key: "motor", label: "Motor", description: "Effort and pursuit", weight: 0.75 },
  ],
  lb: [
    {
      key: "instincts",
      label: "Instincts",
      description: "Diagnoses run and pass quickly",
      weight: 1.5,
    },
    { key: "range", label: "Range", description: "Sideline-to-sideline speed", weight: 1.25 },
    { key: "tackling", label: "Tackling", description: "Form and reliability", weight: 1 },
    {
      key: "coverage",
      label: "Coverage",
      description: "Zone drops and man on backs/TEs",
      weight: 1,
    },
    {
      key: "shedding",
      label: "Block shedding",
      description: "Takes on and sheds blockers",
      weight: 0.75,
    },
  ],
  db: [
    { key: "man", label: "Man coverage", description: "Mirror, press, recovery", weight: 1.5 },
    {
      key: "zone",
      label: "Zone coverage",
      description: "Spacing, eyes, route recognition",
      weight: 1.25,
    },
    {
      key: "ballSkills",
      label: "Ball skills",
      description: "Plays the ball in the air",
      weight: 1,
    },
    { key: "speed", label: "Speed", description: "Long speed and closing burst", weight: 1 },
    {
      key: "tackling",
      label: "Tackling",
      description: "Run support and open-field tackles",
      weight: 0.75,
    },
  ],
  bball: [
    {
      key: "shooting",
      label: "Shooting",
      description: "Catch-and-shoot and off the dribble",
      weight: 1.25,
    },
    { key: "finishing", label: "Finishing", description: "At the rim, through contact", weight: 1 },
    { key: "playmaking", label: "Playmaking", description: "Handle, vision, passing", weight: 1 },
    {
      key: "perimeterD",
      label: "Perimeter defense",
      description: "On-ball and point-of-attack",
      weight: 1,
    },
    {
      key: "rebounding",
      label: "Rebounding",
      description: "Positioning and pursuit",
      weight: 0.75,
    },
    {
      key: "iq",
      label: "Basketball IQ",
      description: "Decisions, spacing, help defense",
      weight: 1,
    },
  ],
};

/** Skills a report grades for a player at this position, or [] for an unknown position. */
export function skillsFor(sport: Sport, position: string): readonly SkillDef[] {
  const def = positionDef(sport, position);
  return def ? SKILLS[def.group] : [];
}

/** Text limits, shared by the Zod schemas, the Mongoose model and the form. */
export const REPORT_LIMITS = {
  listItems: 5,
  listItemLength: 140,
  summaryMax: 2000,
  /** A report can't be submitted with a shorter summary. */
  summaryMinToSubmit: 40,
  comparisonNoteMax: 280,
  reviewCommentMin: 10,
  reviewCommentMax: 1000,
} as const;
