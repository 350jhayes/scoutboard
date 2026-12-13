"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import type { Route } from "next";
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
import { createBoardSchema } from "@/lib/boards/schemas";
import { SPORT_LABELS, type Sport } from "@/lib/sport";

const formSchema = createBoardSchema.pick({ name: true }).extend({
  description: z.string().trim().max(BOARD_LIMITS.descriptionMax),
});
type FormValues = z.infer<typeof formSchema>;

/** "New board" button + dialog. The board's sport is the one selected in the top bar. */
export function NewBoardDialog({ sport }: { sport: Sport }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: { name: "", description: "" },
  });

  function close() {
    setOpen(false);
    setError(null);
    reset();
  }

  async function create(values: FormValues) {
    setPending(true);
    setError(null);
    try {
      const board = await apiSend<BoardDetail>("POST", "/api/boards", { ...values, sport });
      router.push(`/boards/${board.id}` as Route);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <Button variant="primary" onClick={() => setOpen(true)}>
        New board
      </Button>
      <Dialog
        open={open}
        onClose={close}
        label={`New ${SPORT_LABELS[sport]} board`}
        className="w-[min(28rem,92vw)]"
      >
        <form onSubmit={handleSubmit(create)} noValidate className="space-y-4 p-5">
          <h2 className="text-lg text-fg">New {SPORT_LABELS[sport]} board</h2>
          <FormField label="Name" error={errors.name?.message}>
            {(field) => (
              <Input
                {...field}
                data-autofocus
                maxLength={BOARD_LIMITS.nameMax}
                placeholder="e.g. 2027 Big Board"
                {...register("name")}
              />
            )}
          </FormField>
          <FormField
            label="Description (optional)"
            error={errors.description?.message}
            hint="What this board ranks, and how."
          >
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
            <Button variant="ghost" onClick={close} disabled={pending}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={pending}>
              Create board
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
