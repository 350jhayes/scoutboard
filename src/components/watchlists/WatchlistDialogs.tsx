"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { FormField, Input } from "@/components/ui/Input";
import { apiSend, errorMessage } from "@/lib/api/client";
import { WATCHLIST_LIMITS } from "@/lib/boards/config";
import type { WatchlistDetail } from "@/lib/boards/queries";

const formSchema = z.object({
  name: z.string().trim().min(1, "Name the watchlist").max(WATCHLIST_LIMITS.nameMax),
  shared: z.boolean(),
});
type FormValues = z.infer<typeof formSchema>;

/** Create (no `list`) or edit (with `list`) a watchlist's name and sharing. */
function WatchlistFormDialog({
  list,
  onClose,
}: {
  list?: Pick<WatchlistDetail, "id" | "name" | "shared" | "isDefault">;
  onClose: () => void;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: { name: list?.name ?? "", shared: list?.shared ?? false },
  });
  const title = list ? "Edit watchlist" : "New watchlist";

  async function save(values: FormValues) {
    setPending(true);
    setError(null);
    try {
      if (list) {
        await apiSend("PATCH", `/api/watchlists/${list.id}`, values);
        onClose();
        router.refresh();
      } else {
        const created = await apiSend<WatchlistDetail>("POST", "/api/watchlists", values);
        router.push(`/watchlists/${created.id}` as Route);
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open onClose={onClose} label={title} className="w-[min(26rem,92vw)]">
      <form onSubmit={handleSubmit(save)} noValidate className="space-y-4 p-5">
        <h2 className="text-lg text-fg">{title}</h2>
        <FormField label="Name" error={errors.name?.message}>
          {(field) => (
            <Input
              {...field}
              data-autofocus
              maxLength={WATCHLIST_LIMITS.nameMax}
              placeholder="e.g. Edge rushers to see live"
              {...register("name")}
            />
          )}
        </FormField>
        <label className="flex items-start gap-2.5 text-sm">
          <input type="checkbox" className="mt-0.5 size-4 accent-accent" {...register("shared")} />
          <span>
            <span className="text-fg">Share with staff</span>
            <span className="block text-xs text-fg-muted">
              Everyone can see this list. Only you can change it.
            </span>
          </span>
        </label>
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
            {list ? "Save" : "Create watchlist"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export function NewWatchlistButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="primary" onClick={() => setOpen(true)}>
        New watchlist
      </Button>
      {open && <WatchlistFormDialog onClose={() => setOpen(false)} />}
    </>
  );
}

/** Owner actions on a watchlist page: edit name/sharing, delete (not the default list). */
export function WatchlistActions({
  list,
}: {
  list: Pick<WatchlistDetail, "id" | "name" | "shared" | "isDefault">;
}) {
  const router = useRouter();
  const [dialog, setDialog] = useState<"edit" | "delete" | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    setPending(true);
    setError(null);
    try {
      await apiSend("DELETE", `/api/watchlists/${list.id}`);
      router.push("/watchlists");
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex items-center gap-2">
      <Button onClick={() => setDialog("edit")}>Edit</Button>
      {!list.isDefault && (
        <Button variant="ghost" onClick={() => setDialog("delete")}>
          Delete
        </Button>
      )}
      {dialog === "edit" && <WatchlistFormDialog list={list} onClose={() => setDialog(null)} />}
      {dialog === "delete" && (
        <Dialog
          open
          onClose={() => setDialog(null)}
          label="Delete watchlist"
          className="w-[min(26rem,92vw)]"
        >
          <div className="space-y-4 p-5">
            <h2 className="text-lg text-fg">Delete watchlist?</h2>
            <p className="text-sm text-fg-muted">
              <strong className="text-fg">{list.name}</strong> will be removed
              {list.shared ? " for everyone it's shared with" : ""}.
            </p>
            {error && (
              <p role="alert" className="text-sm text-danger">
                {error}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <Button
                variant="ghost"
                onClick={() => setDialog(null)}
                disabled={pending}
                data-autofocus
              >
                Cancel
              </Button>
              <Button variant="danger" loading={pending} onClick={() => void remove()}>
                Delete watchlist
              </Button>
            </div>
          </div>
        </Dialog>
      )}
    </div>
  );
}
