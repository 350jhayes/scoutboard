import type { CSSProperties } from "react";
import { GradeChip } from "@/components/ui/GradeChip";
import { CONSENSUS_PRECISION, gradeTier } from "@/lib/grades";
import { CLASS_LABELS, KEY_MEASUREMENTS, measurementDef, positionDef } from "@/lib/players/config";
import { formatMeasurement, formatRound } from "@/lib/players/format";
import type { PlayerDetail } from "@/lib/players/queries";
import { SPORT_LABELS } from "@/lib/sport";

/** Broadcast-style header: team color stripe, name, key measurements and overall grade. */
export function PlayerHeader({ player }: { player: PlayerDetail }) {
  const position = positionDef(player.sport, player.position);
  const teamStyle = {
    "--team": player.school.primaryColor,
    "--team-2": player.school.secondaryColor,
  } as CSSProperties;

  return (
    <section
      aria-labelledby="player-name"
      style={teamStyle}
      className="overflow-hidden rounded-lg border border-line bg-surface"
    >
      <div aria-hidden="true" className="flex h-1.5">
        <span className="flex-3 bg-(--team)" />
        <span className="flex-1 bg-(--team-2)" />
      </div>

      <div className="grid gap-5 p-5 md:grid-cols-[1fr_auto] lg:grid-cols-[1fr_auto_auto] lg:items-center">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-x-2 text-xs font-semibold tracking-widest text-fg-muted uppercase">
            <span className="rounded border border-(--team) px-1.5 py-0.5 text-fg">
              {player.school.abbr}
            </span>
            <span>{SPORT_LABELS[player.sport]}</span>
            <span aria-hidden="true">·</span>
            <span>{position?.label ?? player.position}</span>
          </p>
          <h1 id="player-name" className="mt-2 leading-none">
            <span className="block text-xl font-semibold text-fg-muted">{player.firstName}</span>
            <span className="block text-4xl font-bold text-fg lg:text-5xl">{player.lastName}</span>
          </h1>
          <p className="mt-2 text-sm text-fg-muted">
            {player.position} · {player.school.name} · {CLASS_LABELS[player.classYear]}
            {player.age ? ` · Age ${player.age}` : ""}
            {player.hometown ? ` · ${player.hometown}` : ""}
          </p>
        </div>

        <dl className="grid grid-cols-4 gap-x-5 gap-y-1 border-line md:col-span-2 md:row-start-2 lg:col-span-1 lg:row-start-auto lg:border-x lg:px-6">
          {KEY_MEASUREMENTS[player.sport].map((key) => {
            const def = measurementDef(player.sport, key);
            if (!def) return null;
            return (
              <div key={key} className="min-w-16">
                <dt className="text-[11px] font-semibold tracking-wider text-fg-subtle uppercase">
                  {def.label}
                </dt>
                <dd className="font-display text-2xl font-semibold text-fg">
                  {formatMeasurement(player.measurements[key], def.format)}
                </dd>
              </div>
            );
          })}
        </dl>

        <div className="flex items-center gap-3 md:row-start-1 md:col-start-2 lg:col-start-3">
          <div className="text-right">
            <p className="text-[11px] font-semibold tracking-wider text-fg-subtle uppercase">
              Overall
            </p>
            <p className="text-sm text-fg-muted">
              {player.grade != null ? gradeTier(player.grade).label : "Not graded"}
            </p>
            <p className="text-xs text-fg-subtle">
              {player.draftYear} · Proj. {formatRound(player.projectedRound)}
            </p>
          </div>
          <GradeChip value={player.grade} size="lg" precision={CONSENSUS_PRECISION} />
        </div>
      </div>
    </section>
  );
}
