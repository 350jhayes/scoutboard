import { ApiError } from "@/lib/api/errors";
import { withApi } from "@/lib/api/handler";
import { PERMISSIONS } from "@/lib/auth/roles";
import { getBoard, type BoardDetail } from "@/lib/boards/queries";
import { saveBoardRowsSchema, updateBoardSchema } from "@/lib/boards/schemas";
import { deleteBoard, saveBoardRows, updateBoard } from "@/lib/boards/service";
import type { SessionUser } from "@/lib/auth/users";
import { idParamsSchema } from "@/lib/validation/ids";

async function found(user: SessionUser, id: string): Promise<BoardDetail> {
  const board = await getBoard(user, id);
  if (!board) throw new ApiError("NOT_FOUND", "Board not found");
  return board;
}

/** GET /api/boards/:id: the board with its rows and player details. */
export const GET = withApi(
  { access: { permission: PERMISSIONS.BOARDS_READ }, params: idParamsSchema },
  async ({ user, params }) => found(user, params.id),
);

/** PUT /api/boards/:id: saves the whole order. Body: { version, rows }. 409 if stale. */
export const PUT = withApi(
  {
    access: { permission: PERMISSIONS.BOARDS_WRITE },
    params: idParamsSchema,
    body: saveBoardRowsSchema,
  },
  async ({ user, params, body }) => {
    await saveBoardRows(user, params.id, body);
    return found(user, params.id);
  },
);

/** PATCH /api/boards/:id: rename or re-describe. Body: { version, name?, description? }. */
export const PATCH = withApi(
  {
    access: { permission: PERMISSIONS.BOARDS_WRITE },
    params: idParamsSchema,
    body: updateBoardSchema,
  },
  async ({ user, params, body }) => {
    await updateBoard(user, params.id, body);
    return found(user, params.id);
  },
);

/** DELETE /api/boards/:id: the owner, or boards:manage, only. */
export const DELETE = withApi(
  { access: { permission: PERMISSIONS.BOARDS_WRITE }, params: idParamsSchema },
  async ({ user, params }) => {
    await deleteBoard(user, params.id);
    return { id: params.id };
  },
);
