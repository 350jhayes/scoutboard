"use client";

import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { PlayerPickerDialog } from "@/components/players/PlayerPickerDialog";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";

export function ChoosePlayerClient({ notFound }: { notFound: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  return (
    <>
      <EmptyState
        title={notFound ? "Player not found" : "Pick a player"}
        description="Reports are written about one player. Search for them by name or school, or start from their profile."
        action={
          <Button variant="primary" onClick={() => setOpen(true)}>
            Choose a player
          </Button>
        }
      />
      <PlayerPickerDialog
        open={open}
        onClose={() => setOpen(false)}
        title="Choose a player to scout"
        onPick={(p) => router.push(`/reports/new?player=${p.id}` as Route)}
      />
    </>
  );
}
