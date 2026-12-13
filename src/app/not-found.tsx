import type { Metadata } from "next";
import Link from "next/link";
import { buttonClasses } from "@/components/ui/Button";

export const metadata: Metadata = { title: "Not found" };

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <p className="font-display text-7xl font-bold text-fg-subtle">404</p>
      <h1 className="mt-2 text-2xl">Off the board</h1>
      <p className="mt-2 max-w-sm text-sm text-fg-muted">
        We couldn&apos;t find that page. It may have moved, or the link is wrong.
      </p>
      <Link href="/dashboard" className={buttonClasses("primary", "md", "mt-6")}>
        Back to dashboard
      </Link>
    </main>
  );
}
