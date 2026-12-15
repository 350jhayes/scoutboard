import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { BoardClient } from "@/app/(app)/boards/[id]/BoardClient";
import { BoardPresence, LiveBoardProvider } from "@/components/boards/LiveBoard";
import { Badge } from "@/components/ui/Badge";
import { PERMISSIONS } from "@/lib/auth/roles";
import { getCurrentUser, requirePermission } from "@/lib/auth/session";
import { canDeleteBoard, canEditBoards } from "@/lib/boards/access";
import { getBoard } from "@/lib/boards/queries";
import { formatAgo, formatDateTime } from "@/lib/dates";
import { realtimeEnabled } from "@/lib/realtime/server";
import { SPORT_LABELS } from "@/lib/sport";

type Params = { params: Promise<{ id: string }> };

const loadBoard = cache(getBoard);

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const [{ id }, user] = await Promise.all([params, getCurrentUser()]);
  const board = user ? await loadBoard(user, id) : null;
  return { title: board?.name ?? "Board not found" };
}

export default async function BoardPage({ params }: Params) {
  const [{ id }, user] = await Promise.all([params, requirePermission(PERMISSIONS.BOARDS_READ)]);
  const board = await loadBoard(user, id);
  if (!board) notFound();
  const now = new Date().toISOString();

  return (
    <LiveBoardProvider
      boardId={board.id}
      me={{ id: user.id, name: user.name }}
      enabled={realtimeEnabled()}
    >
      <nav aria-label="Breadcrumb" className="mb-2 text-xs text-fg-muted">
        <Link href="/boards" className="hover:text-fg">
          Big Boards
        </Link>
        <span aria-hidden="true"> / </span>
        <span>{SPORT_LABELS[board.sport]}</span>
      </nav>
      <header className="mb-4">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl leading-none text-fg">{board.name}</h1>
          <Badge tone="info">{SPORT_LABELS[board.sport]}</Badge>
        </div>
        {board.description && (
          <p className="mt-1.5 max-w-3xl text-sm text-fg-muted">{board.description}</p>
        )}
        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-fg-subtle">
            Owned by {board.ownerName} · Last edited by {board.updatedByName}{" "}
            <time dateTime={board.updatedAt} title={formatDateTime(board.updatedAt)}>
              {formatAgo(board.updatedAt, now)}
            </time>
          </p>
          <BoardPresence />
        </div>
      </header>

      {/* Remounts with fresh data whenever the server's version moves past ours. */}
      <BoardClient
        key={board.version}
        board={board}
        canEdit={canEditBoards(user)}
        canDelete={canDeleteBoard(user, board)}
        me={user.id}
      />
    </LiveBoardProvider>
  );
}
