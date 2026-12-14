import type { Route } from "next";
import Link from "next/link";
import { GradeChip } from "@/components/ui/GradeChip";
import type { BoardSummary } from "@/lib/boards/queries";
import { formatAgo, formatDateTime } from "@/lib/dates";
import { CONSENSUS_PRECISION } from "@/lib/grades";

/** A board in the boards grid: name, who and when, and its top three players. */
export function BoardCard({ board, now }: { board: BoardSummary; now: string }) {
  return (
    <article className="group relative flex flex-col rounded-lg border border-line bg-surface p-4 transition-colors duration-150 hover:border-line-strong">
      <h2 className="text-lg leading-tight text-fg">
        <Link
          href={`/boards/${board.id}` as Route}
          className="after:absolute after:inset-0 after:rounded-lg group-hover:text-accent"
        >
          {board.name}
        </Link>
      </h2>
      {board.description && (
        <p className="mt-1 line-clamp-2 text-sm text-fg-muted">{board.description}</p>
      )}

      <ol className="mt-3 mb-4 space-y-1.5" aria-label={`Top of ${board.name}`}>
        {board.top.map((p, i) => (
          <li key={p.id} className="flex items-center gap-2 text-sm">
            <span className="w-4 text-right text-fg-subtle" data-numeric>
              {i + 1}
            </span>
            <span className="min-w-0 flex-1 truncate text-fg">{p.name}</span>
            <span className="text-xs text-fg-muted">{p.position}</span>
            <GradeChip value={p.grade} size="sm" precision={CONSENSUS_PRECISION} />
          </li>
        ))}
        {board.top.length === 0 && <li className="text-sm text-fg-subtle">No players yet</li>}
      </ol>

      <dl className="mt-auto flex flex-wrap gap-x-4 gap-y-1 border-t border-line pt-3 text-xs text-fg-muted [&_dd]:text-fg">
        <div className="flex gap-1">
          <dt>Players</dt>
          <dd data-numeric>{board.playerCount}</dd>
        </div>
        <div className="flex gap-1">
          <dt>Tiers</dt>
          <dd data-numeric>{board.tierCount}</dd>
        </div>
        <div className="flex gap-1">
          <dt className="sr-only">Owner</dt>
          <dd>{board.ownerName}</dd>
        </div>
        <div className="ml-auto flex gap-1">
          <dt className="sr-only">Updated</dt>
          <dd>
            <time dateTime={board.updatedAt} title={formatDateTime(board.updatedAt)}>
              {formatAgo(board.updatedAt, now)}
            </time>
          </dd>
        </div>
      </dl>
    </article>
  );
}
