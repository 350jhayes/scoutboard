import Link from "next/link";
import { buttonClasses } from "@/components/ui/Button";

export default function WatchlistNotFound() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center py-20 text-center">
      <p className="font-display text-6xl font-bold text-fg-subtle">404</p>
      <h1 className="mt-2 text-2xl">Watchlist not found</h1>
      <p className="mt-2 text-sm text-fg-muted">
        It doesn&apos;t exist, or it&apos;s private to its owner.
      </p>
      <Link href="/watchlists" className={buttonClasses("primary", "md", "mt-6")}>
        Your watchlists
      </Link>
    </div>
  );
}
