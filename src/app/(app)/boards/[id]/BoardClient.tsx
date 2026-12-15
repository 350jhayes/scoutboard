"use client";

import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type UniqueIdentifier,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { BoardDetailsDialog, DeleteBoardDialog } from "@/components/boards/BoardDialogs";
import { useLiveBoard } from "@/components/boards/LiveBoard";
import { TierLabel } from "@/components/boards/TierLabel";
import { PlayerPickerDialog } from "@/components/players/PlayerPickerDialog";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { GradeChip } from "@/components/ui/GradeChip";
import { IconArrowDown, IconArrowUp, IconGrip, IconX } from "@/components/ui/icons";
import { RowActions, THead, Table, TableContainer, Td, Th } from "@/components/ui/Table";
import { ApiClientError, apiGet, apiSend, errorMessage } from "@/lib/api/client";
import { BOARD_LIMITS, nextTierLabel } from "@/lib/boards/config";
import { changedRowKeys, describeChanges, diffRows, remoteAction } from "@/lib/boards/live";
import type { BoardDetail, BoardPlayer } from "@/lib/boards/queries";
import {
  addPlayer,
  addTier,
  annotateRows,
  moveRow,
  playerIds,
  rankDelta,
  removeRow,
  renameTier,
  shiftRow,
  tierCount,
  type AnnotatedPlayerRow,
  type AnnotatedRow,
  type AnnotatedTierRow,
  type BoardRow,
} from "@/lib/boards/rows";
import { cn } from "@/lib/cn";
import { CONSENSUS_PRECISION } from "@/lib/grades";
import { fullName } from "@/lib/players/format";
import { REALTIME_CONFIG } from "@/lib/realtime/events";
import { SPORT_LABELS } from "@/lib/sport";

type SaveError = { message: string; conflict: boolean };
/** `by` is null when we only know the board may have moved on (after reconnecting). */
type PendingRemote = { version: number; by: string | null; details: boolean };

/**
 * The big board: a drag-and-drop ranked list with tier dividers (dnd-kit, mouse, touch
 * and keyboard). Every change shows immediately and autosaves the whole order with the
 * version it was based on. Saves run one at a time; if one fails (e.g. someone else saved
 * first: 409), the board rolls back to the last saved order and says why.
 *
 * With live collaboration on, other people's saves load in as soon as this copy is idle
 * (not mid-drag, saving or in a dialog), the rows they changed are highlighted, and a
 * polite live region says what happened ("Sam moved Eli Ruiz to #2").
 */
export function BoardClient({
  board,
  canEdit: canEditProp,
  canDelete,
  me,
}: {
  board: BoardDetail;
  canEdit: boolean;
  canDelete: boolean;
  /** The viewer's user id, to say "You" for their own changes from another tab. */
  me: string;
}) {
  const router = useRouter();
  const live = useLiveBoard();
  const [rows, setRows] = useState<BoardRow[]>(board.rows);
  const [players, setPlayers] = useState<Record<string, BoardPlayer>>(board.players);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [saveError, setSaveError] = useState<SaveError | null>(null);
  const [dialog, setDialog] = useState<"add" | "details" | "delete" | null>(null);
  const [dragging, setDragging] = useState(false);
  const [remoteNote, setRemoteNote] = useState<string | null>(null);
  const [highlighted, setHighlighted] = useState<ReadonlySet<string>>(new Set());
  const [deletedBy, setDeletedBy] = useState<string | null>(null);
  const canEdit = canEditProp && !deletedBy;

  // Save bookkeeping lives in refs: it changes between renders, never drives them.
  const version = useRef(board.version);
  const lastSaved = useRef<BoardRow[]>(board.rows);
  const queued = useRef<BoardRow[] | null>(null);
  const inFlight = useRef(false);

  // ---- Live updates ------------------------------------------------------------------
  // The newest save someone else announced that we haven't loaded yet. Taken only while
  // idle, so rows never jump under a drag, a pending save or an open dialog.
  const [pending, setPending] = useState<PendingRemote | null>(null);
  const busy = dragging || saving || dialog !== null;

  useEffect(() => {
    if (!live) return;
    const who = (by: { id: string; name: string }) => (by.id === me ? "You" : by.name);
    return live.subscribe({
      onUpdated: (event) => {
        if (event.version <= version.current) return; // e.g. our own save coming back
        setPending((current) => ({
          version: Math.max(event.version, current?.version ?? 0),
          by: who(event.by),
          details: (current?.details ?? false) || event.change === "details",
        }));
      },
      onDeleted: (event) => setDeletedBy(who(event.by)),
      // We may have missed saves while offline: check the server's version.
      onResync: () =>
        setPending((current) => current ?? { version: Infinity, by: null, details: false }),
    });
  }, [live, me]);

  useEffect(() => {
    if (!pending || deletedBy) return;
    const action = remoteAction({
      remoteVersion: pending.version,
      localVersion: version.current,
      busy,
    });
    if (action === "defer") return;
    let cancelled = false;
    void (async () => {
      if (action === "ignore") {
        // Our own save already moved past it while we were busy.
        setPending(null);
        return;
      }
      if (pending.details) {
        // The name or description changed: re-render the page (header included).
        router.refresh();
        return;
      }
      try {
        const fresh = await apiGet<BoardDetail>(`/api/boards/${board.id}`);
        if (cancelled) return;
        if (fresh.version > version.current) {
          const changes = diffRows(rows, fresh.rows);
          const named = { ...players, ...fresh.players };
          const nameOf = (id: string) => (named[id] ? fullName(named[id]) : null);
          version.current = fresh.version;
          lastSaved.current = fresh.rows;
          setPlayers(named);
          setRows(fresh.rows);
          setHighlighted(new Set(changedRowKeys(changes)));
          setRemoteNote(
            pending.by
              ? describeChanges(pending.by, changes, fresh.rows, nameOf)
              : "This board was updated while you were offline",
          );
        }
      } catch {
        // Gone (deleted) or unreachable: the next event or a reload sorts it out.
      }
      if (!cancelled) setPending(null);
    })();
    return () => {
      cancelled = true;
    };
  }, [pending, busy, deletedBy, board.id, rows, players, router]);

  useEffect(() => {
    if (highlighted.size === 0) return;
    const timer = setTimeout(() => setHighlighted(new Set()), REALTIME_CONFIG.highlightMs);
    return () => clearTimeout(timer);
  }, [highlighted]);

  const annotated = useMemo(() => annotateRows(rows), [rows]);
  const playerCount = annotated.filter((r) => r.kind === "player").length;
  const tiers = tierCount(rows);

  async function flush() {
    if (inFlight.current) return; // the running loop picks up the newest order
    inFlight.current = true;
    setSaving(true);
    setSaveError(null);
    try {
      while (queued.current) {
        const next = queued.current;
        queued.current = null;
        const saved = await apiSend<BoardDetail>("PUT", `/api/boards/${board.id}`, {
          version: version.current,
          rows: next,
        });
        version.current = saved.version;
        lastSaved.current = next;
        setPlayers((current) => ({ ...current, ...saved.players }));
      }
      setSavedAt(Date.now());
    } catch (err) {
      queued.current = null;
      setRows(lastSaved.current);
      setSaveError({
        message: errorMessage(err),
        conflict: err instanceof ApiClientError && err.status === 409,
      });
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  function commit(next: BoardRow[]) {
    setRows(next);
    queued.current = next;
    void flush();
  }

  function pickPlayer(p: {
    id: string;
    sport: BoardPlayer["sport"];
    firstName: string;
    lastName: string;
    position: string;
    schoolAbbr: string;
    grade: number | null;
  }) {
    // Shown at once from the search result; the save response fills in the rest.
    setPlayers((current) => ({
      ...current,
      [p.id]: { ...p, approvedReports: 0, consensusRank: null },
    }));
    commit(addPlayer(rows, p.id));
  }

  const labelFor = (key: UniqueIdentifier): string => {
    const row = annotated.find((r) => r.key === key);
    if (!row) return "Row";
    if (row.kind === "tier") return `Divider ${row.row.label}`;
    const p = players[row.row.playerId];
    return p ? fullName(p) : "Player";
  };
  const positionOf = (key: UniqueIdentifier) => annotated.findIndex((r) => r.key === key) + 1;

  const announcements: Announcements = {
    onDragStart: ({ active }) =>
      `Picked up ${labelFor(active.id)}, position ${positionOf(active.id)} of ${rows.length}.`,
    // Picking a row up also reports it "over" its own spot: stay quiet so the
    // "Picked up" announcement isn't immediately replaced.
    onDragOver: ({ active, over }) =>
      over?.id === active.id
        ? undefined
        : over
          ? `${labelFor(active.id)} moved to position ${positionOf(over.id)} of ${rows.length}.`
          : `${labelFor(active.id)} is no longer over the board.`,
    onDragEnd: ({ active, over }) =>
      over
        ? `${labelFor(active.id)} dropped at position ${positionOf(over.id)} of ${rows.length}.`
        : `${labelFor(active.id)} dropped.`,
    onDragCancel: ({ active }) => `Moving ${labelFor(active.id)} cancelled.`,
  };

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function onDragEnd({ active, over }: DragEndEvent) {
    setDragging(false);
    if (over && active.id !== over.id) commit(moveRow(rows, String(active.id), String(over.id)));
  }

  const status = saving
    ? "Saving…"
    : saveError
      ? "Not saved"
      : savedAt
        ? "All changes saved"
        : `${playerCount} ${playerCount === 1 ? "player" : "players"} · ${tiers} ${tiers === 1 ? "tier" : "tiers"}`;

  const rowProps = {
    players,
    editable: canEdit,
    onMove: (key: string, by: -1 | 1) => commit(shiftRow(rows, key, by)),
    onRemove: (key: string) => commit(removeRow(rows, key)),
    onRename: (id: string, label: string) => commit(renameTier(rows, id, label)),
  };

  const table = (
    <TableContainer className="max-h-[calc(100vh-15rem)]">
      <Table className="table-fixed">
        <caption className="sr-only">
          {board.name}: {playerCount} players ranked in order
          {canEdit ? ". Rows can be reordered." : ""}
        </caption>
        <colgroup>
          {canEdit && <col className="w-9" />}
          <col className="w-12" />
          <col />
          <col className="w-16" />
          <col className="hidden w-20 sm:table-column" />
          <col className="w-20" />
          <col className="hidden w-20 md:table-column" />
          <col className="w-24" />
          {canEdit && <col className="w-28" />}
        </colgroup>
        <THead>
          <tr>
            {canEdit && (
              <Th>
                <span className="sr-only">Reorder</span>
              </Th>
            )}
            <Th align="right">#</Th>
            <Th>Player</Th>
            <Th>Pos</Th>
            <Th className="hidden sm:table-cell">School</Th>
            <Th align="right">Grade</Th>
            <Th align="right" className="hidden md:table-cell">
              Reports
            </Th>
            <Th align="right" title="Board rank compared with the consensus grade order">
              vs Cons.
            </Th>
            {canEdit && (
              <Th align="right">
                <span className="sr-only">Actions</span>
              </Th>
            )}
          </tr>
        </THead>
        <tbody>
          {annotated.map((row, index) =>
            canEdit ? (
              <SortableBoardRow
                key={row.key}
                row={row}
                highlighted={highlighted.has(row.key)}
                first={index === 0}
                last={index === annotated.length - 1}
                {...rowProps}
              />
            ) : (
              <tr key={row.key} className={rowClass(row, false, highlighted.has(row.key))}>
                <BoardRowCells row={row} first last highlighted={false} {...rowProps} />
              </tr>
            ),
          )}
        </tbody>
      </Table>
    </TableContainer>
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {canEdit ? (
          <>
            <Button
              variant="primary"
              onClick={() => setDialog("add")}
              disabled={playerCount >= BOARD_LIMITS.playersMax}
            >
              Add player
            </Button>
            <Button
              onClick={() => commit(addTier(rows, crypto.randomUUID(), nextTierLabel(tiers)))}
              disabled={tiers >= BOARD_LIMITS.tiersMax}
            >
              Add tier
            </Button>
            <Button variant="ghost" onClick={() => setDialog("details")} disabled={saving}>
              Edit details
            </Button>
            {canDelete && (
              <Button variant="ghost" onClick={() => setDialog("delete")} disabled={saving}>
                Delete
              </Button>
            )}
          </>
        ) : (
          <p className="text-sm text-fg-muted">View only: your role can&apos;t edit boards.</p>
        )}
        <div className="ml-auto flex flex-wrap items-center justify-end gap-x-3 gap-y-1">
          {live && live.status !== "off" && (
            // Someone else's change, said once by screen readers and shown until the next.
            <p aria-live="polite" className="text-xs text-accent" data-testid="remote-note">
              {remoteNote}
            </p>
          )}
          <p role="status" className={cn("text-xs", saveError ? "text-danger" : "text-fg-muted")}>
            {status}
          </p>
        </div>
      </div>

      {deletedBy && (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-3 rounded-md border border-warning/50 bg-warning/10 px-3 py-2 text-sm text-fg"
        >
          <span>{deletedBy} deleted this board. Changes here can no longer be saved.</span>
          <Link href="/boards" className="font-medium text-accent hover:text-accent-hover">
            Back to Big Boards
          </Link>
        </div>
      )}

      {saveError && (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-3 rounded-md border border-danger/50 bg-danger/10 px-3 py-2 text-sm text-fg"
        >
          <span>Your last change wasn&apos;t saved. {saveError.message}</span>
          {saveError.conflict && (
            <Button size="sm" onClick={() => router.refresh()}>
              Reload board
            </Button>
          )}
        </div>
      )}

      {rows.length === 0 ? (
        <EmptyState
          className="bg-surface"
          title="No players on this board yet"
          description={
            canEdit
              ? `Add ${SPORT_LABELS[board.sport]} players, then drag them into order and split them into tiers.`
              : "Nobody has added players yet."
          }
          action={
            canEdit && (
              <Button variant="primary" onClick={() => setDialog("add")}>
                Add player
              </Button>
            )
          }
        />
      ) : canEdit ? (
        <DndContext
          // A stable id keeps dnd-kit's generated aria ids identical on server and client.
          id={`board-${board.id}`}
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragStart={() => setDragging(true)}
          onDragEnd={onDragEnd}
          onDragCancel={() => setDragging(false)}
          accessibility={{
            announcements,
            screenReaderInstructions: {
              draggable:
                "To reorder, press Space or Enter to pick up the row, use the up and down arrow keys to move it, then press Space or Enter to drop it. Press Escape to cancel.",
            },
          }}
        >
          <SortableContext
            items={annotated.map((r) => r.key)}
            strategy={verticalListSortingStrategy}
          >
            {table}
          </SortableContext>
        </DndContext>
      ) : (
        table
      )}

      {canEdit && (
        <>
          <PlayerPickerDialog
            open={dialog === "add"}
            onClose={() => setDialog(null)}
            onPick={pickPlayer}
            title={`Add an ${SPORT_LABELS[board.sport]} player`}
            sport={board.sport}
            excludeIds={playerIds(rows)}
          />
          {dialog === "details" && (
            <BoardDetailsDialog
              board={board}
              version={() => version.current}
              onClose={() => setDialog(null)}
            />
          )}
          {dialog === "delete" && (
            <DeleteBoardDialog board={board} onClose={() => setDialog(null)} />
          )}
        </>
      )}
    </div>
  );
}

// ---- Rows ----------------------------------------------------------------------------

type RowProps = {
  row: AnnotatedRow;
  highlighted: boolean;
  first: boolean;
  last: boolean;
  players: Record<string, BoardPlayer>;
  editable: boolean;
  onMove: (key: string, by: -1 | 1) => void;
  onRemove: (key: string) => void;
  onRename: (id: string, label: string) => void;
};

function rowClass(row: AnnotatedRow, dragging = false, highlighted = false) {
  return cn(
    "group border-b border-line transition-colors duration-150 last:border-b-0",
    // Highlighted: changed by someone else a moment ago (live boards).
    highlighted ? "bg-accent/15" : row.kind === "tier" ? "bg-raised" : "hover:bg-raised/60",
    dragging && "relative z-20 bg-overlay shadow-lg shadow-canvas",
  );
}

function SortableBoardRow(props: RowProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: props.row.key });
  return (
    <tr
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={rowClass(props.row, isDragging, props.highlighted)}
    >
      <Td className="px-1">
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          aria-label={`Reorder ${rowName(props.row, props.players)}`}
          className="flex size-7 cursor-grab touch-none items-center justify-center rounded text-fg-subtle hover:bg-overlay hover:text-fg active:cursor-grabbing"
        >
          <IconGrip />
        </button>
      </Td>
      <BoardRowCells {...props} />
    </tr>
  );
}

function rowName(row: AnnotatedRow, players: Record<string, BoardPlayer>): string {
  if (row.kind === "tier") return `divider ${row.row.label}`;
  const p = players[row.row.playerId];
  return p ? fullName(p) : "player";
}

function BoardRowCells(props: RowProps) {
  return props.row.kind === "tier" ? (
    <TierCells {...props} row={props.row} />
  ) : (
    <PlayerCells {...props} row={props.row} />
  );
}

function MoveButtons({
  name,
  rowKey,
  first,
  last,
  onMove,
  onRemove,
}: {
  name: string;
  rowKey: string;
  first: boolean;
  last: boolean;
  onMove: RowProps["onMove"];
  onRemove: RowProps["onRemove"];
}) {
  const iconButton =
    "flex size-7 items-center justify-center rounded text-fg-subtle hover:bg-overlay hover:text-fg disabled:pointer-events-none disabled:opacity-30";
  return (
    <RowActions>
      <button
        type="button"
        className={iconButton}
        disabled={first}
        onClick={() => onMove(rowKey, -1)}
        aria-label={`Move ${name} up`}
      >
        <IconArrowUp />
      </button>
      <button
        type="button"
        className={iconButton}
        disabled={last}
        onClick={() => onMove(rowKey, 1)}
        aria-label={`Move ${name} down`}
      >
        <IconArrowDown />
      </button>
      <button
        type="button"
        className={cn(iconButton, "hover:text-danger")}
        onClick={() => onRemove(rowKey)}
        aria-label={`Remove ${name}`}
      >
        <IconX />
      </button>
    </RowActions>
  );
}

function PlayerCells({
  row,
  players,
  editable,
  first,
  last,
  onMove,
  onRemove,
}: RowProps & { row: AnnotatedPlayerRow }) {
  const p = players[row.row.playerId];
  if (!p) return null;
  const delta = rankDelta(row.rank, p.consensusRank);
  const name = fullName(p);
  return (
    <>
      <Td align="right" className="font-display text-base font-semibold text-fg-muted">
        {row.rank}
      </Td>
      <Td className="truncate">
        <Link href={`/players/${p.id}` as Route} className="font-medium text-fg hover:text-accent">
          {name}
        </Link>
      </Td>
      <Td className="text-fg-muted">{p.position}</Td>
      <Td className="hidden text-fg-muted sm:table-cell">{p.schoolAbbr}</Td>
      <Td align="right">
        <GradeChip value={p.grade} precision={CONSENSUS_PRECISION} />
      </Td>
      <Td align="right" className="hidden text-fg-muted md:table-cell">
        {p.approvedReports || "–"}
      </Td>
      <Td align="right">
        <RankDelta delta={delta} consensusRank={p.consensusRank} />
      </Td>
      {editable && (
        <Td align="right" className="px-1">
          <MoveButtons
            name={name}
            rowKey={row.key}
            first={first}
            last={last}
            onMove={onMove}
            onRemove={onRemove}
          />
        </Td>
      )}
    </>
  );
}

function RankDelta({
  delta,
  consensusRank,
}: {
  delta: number | null;
  consensusRank: number | null;
}) {
  if (delta == null) return <span className="text-fg-subtle">–</span>;
  const title = `Consensus #${consensusRank}`;
  if (delta === 0) {
    return (
      <span className="text-fg-subtle" title={title}>
        =<span className="sr-only"> matches consensus</span>
      </span>
    );
  }
  const up = delta > 0;
  return (
    <span className={up ? "text-success" : "text-danger"} title={title}>
      <span aria-hidden="true">{up ? "▲" : "▼"}</span>
      {Math.abs(delta)}
      <span className="sr-only"> {up ? "spots above" : "spots below"} consensus</span>
    </span>
  );
}

function TierCells({
  row,
  editable,
  first,
  last,
  onMove,
  onRemove,
  onRename,
}: RowProps & { row: AnnotatedTierRow }) {
  return (
    <>
      {/* Spans rank through "vs Cons."; the handle and actions cells sit either side. */}
      <Td colSpan={7} className="py-1.5">
        <div className="flex items-center gap-3">
          <span aria-hidden="true" className="h-4 w-1 rounded-full bg-accent" />
          <TierLabel
            label={row.row.label}
            editable={editable}
            onRename={(label) => onRename(row.row.id, label)}
          />
          <span className="text-xs text-fg-subtle">
            {row.size} {row.size === 1 ? "player" : "players"}
          </span>
        </div>
      </Td>
      {editable && (
        <Td align="right" className="px-1">
          <MoveButtons
            name={`divider ${row.row.label}`}
            rowKey={row.key}
            first={first}
            last={last}
            onMove={onMove}
            onRemove={onRemove}
          />
        </Td>
      )}
    </>
  );
}
