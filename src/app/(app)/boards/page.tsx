import type { Metadata } from "next";
import { cookies } from "next/headers";
import { PageHeader } from "@/app/(app)/PageHeader";
import { BoardCard } from "@/components/boards/BoardCard";
import { NewBoardDialog } from "@/components/boards/NewBoardDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { PERMISSIONS } from "@/lib/auth/roles";
import { requirePermission } from "@/lib/auth/session";
import { canEditBoards } from "@/lib/boards/access";
import { listBoards } from "@/lib/boards/queries";
import { SPORT_COOKIE, SPORT_LABELS, parseSport } from "@/lib/sport";

export const metadata: Metadata = { title: "Big Boards" };

/** The selected sport's boards, most recently edited first. */
export default async function BoardsPage() {
  const [user, cookieStore] = await Promise.all([
    requirePermission(PERMISSIONS.BOARDS_READ),
    cookies(),
  ]);
  const sport = parseSport(cookieStore.get(SPORT_COOKIE)?.value);
  const boards = await listBoards(user, { sport });
  const editor = canEditBoards(user);

  return (
    <>
      <PageHeader
        title={`${SPORT_LABELS[sport]} Big Boards`}
        description={`${boards.length} ${boards.length === 1 ? "board" : "boards"}${editor ? "" : " · view only"}`}
        actions={editor && <NewBoardDialog sport={sport} />}
      />
      {boards.length === 0 ? (
        <EmptyState
          className="rounded-lg border border-line bg-surface"
          title={`No ${SPORT_LABELS[sport]} boards yet`}
          description={
            editor
              ? "Start a board, add players and drag them into order."
              : "GMs and analysts build boards. They'll appear here."
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {boards.map((board) => (
            <BoardCard key={board.id} board={board} now={new Date().toISOString()} />
          ))}
        </div>
      )}
    </>
  );
}
