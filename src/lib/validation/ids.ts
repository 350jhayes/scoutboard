import { z } from "zod";

/** A MongoDB ObjectId as a 24-character hex string. */
export const objectIdSchema = z.string().regex(/^[a-f0-9]{24}$/i, "Invalid id");

/** Route params for `[id]` segments. */
export const idParamsSchema = z.object({ id: objectIdSchema });
