import { ApiError } from "@/lib/api/errors";
import { json, withApi } from "@/lib/api/handler";
import { PERMISSIONS } from "@/lib/auth/roles";
import { getBoard, listBoards } from "@/lib/boards/queries";
import { boardQuerySchema, createBoardSchema } from "@/lib/boards/schemas";
import { createBoard } from "@/lib/boards/service";

/** GET /api/boards?sport=&q=&limit=: boards newest first (also the ⌘K board search). */
export const GET = withApi(
  { access: { permission: PERMISSIONS.BOARDS_READ }, query: boardQuerySchema },
  async ({ user, query }) => listBoards(user, query),
);

/** POST /api/boards: starts an empty board for one sport. */
export const POST = withApi(
  { access: { permission: PERMISSIONS.BOARDS_WRITE }, body: createBoardSchema },
  async ({ user, body }) => {
    const id = await createBoard(user, body);
    const board = await getBoard(user, id);
    if (!board) throw new ApiError("INTERNAL_ERROR", "Board was not saved");
    return json(board, { status: 201 });
  },
);
