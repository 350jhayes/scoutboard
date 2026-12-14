"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { FormField, Input, Textarea } from "@/components/ui/Input";
import { apiSend, errorMessage } from "@/lib/api/client";
import { BOARD_LIMITS } from "@/lib/boards/config";
import type { BoardDetail } from "@/lib/boards/queries";

const detailsSchema = z.object({
  name: z.string().trim().min(1, "Name the board").max(BOARD_LIMITS.nameMax),
  description: z.string().trim().max(BOARD_LIMITS.descriptionMax),
});
type DetailsValues = z.infer<typeof detailsSchema>;

/** Rename or re-describe a board. `version` is read at submit time (autosaves bump it). */
export function BoardDetailsDialog({
  board,
  version,
  onClose,
}: {
  board: Pick<BoardDetail, "id" | "name" | "description">;
  version: () => number;
  onClose: () => void;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<DetailsValues>({
    resolver: zodResolver(detailsSchema),
    defaultValues: { name: board.name, description: board.description },
  });

  async function save(values: DetailsValues) {
    setPending(true);
    setError(null);
    try {
      await apiSend("PATCH", `/api/boards/${board.id}`, { ...values, version: version() });
      onClose();
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open onClose={onClose} label="Edit board details" className="w-[min(28rem,92vw)]">
      <form onSubmit={handleSubmit(save)} noValidate className="space-y-4 p-5">
        <h2 className="text-lg text-fg">Edit board details</h2>
        <FormField label="Name" error={errors.name?.message}>
          {(field) => (
            <Input
              {...field}
              data-autofocus
              maxLength={BOARD_LIMITS.nameMax}
              {...register("name")}
            />
          )}
        </FormField>
        <FormField label="Description (optional)" error={errors.description?.message}>
          {(field) => (
            <Textarea
              {...field}
              rows={3}
              maxLength={BOARD_LIMITS.descriptionMax}
              {...register("description")}
            />
          )}
        </FormField>
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={pending}>
            Save
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

/** Confirms, deletes and returns to the boards list. */
export function DeleteBoardDialog({
  board,
  onClose,
}: {
  board: Pick<BoardDetail, "id" | "name">;
  onClose: () => void;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    setPending(true);
    setError(null);
    try {
      await apiSend("DELETE", `/api/boards/${board.id}`);
      router.push("/boards");
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open onClose={onClose} label="Delete board" className="w-[min(26rem,92vw)]">
      <div className="space-y-4 p-5">
        <h2 className="text-lg text-fg">Delete board?</h2>
        <p className="text-sm text-fg-muted">
          <strong className="text-fg">{board.name}</strong> and its order will be removed for
          everyone. Players and reports aren&apos;t affected.
        </p>
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={pending} data-autofocus>
            Cancel
          </Button>
          <Button variant="danger" loading={pending} onClick={() => void remove()}>
            Delete board
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
