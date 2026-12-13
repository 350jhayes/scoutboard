import Link from "next/link";
import { buttonClasses } from "@/components/ui/Button";

export default function PlayerNotFound() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center py-20 text-center">
      <p className="font-display text-6xl font-bold text-fg-subtle">404</p>
      <h1 className="mt-2 text-2xl">Player not found</h1>
      <p className="mt-2 text-sm text-fg-muted">
        This player isn&apos;t in the database. The link may be out of date.
      </p>
      <Link href="/players" className={buttonClasses("primary", "md", "mt-6")}>
        Browse players
      </Link>
    </div>
  );
}
