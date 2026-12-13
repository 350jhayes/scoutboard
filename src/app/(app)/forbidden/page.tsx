import type { Metadata } from "next";
import Link from "next/link";
import { buttonClasses } from "@/components/ui/Button";
import { HOME_PATH } from "@/lib/auth/access";

export const metadata: Metadata = { title: "Access denied" };

export default function ForbiddenPage() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center py-20 text-center">
      <p className="font-display text-6xl font-bold text-fg-subtle">403</p>
      <h1 className="mt-2 text-2xl">Access denied</h1>
      <p className="mt-2 text-sm text-fg-muted">
        Your role doesn&apos;t have access to that page. Ask an admin if you think this is a
        mistake.
      </p>
      <Link href={HOME_PATH} className={buttonClasses("primary", "md", "mt-6")}>
        Back to dashboard
      </Link>
    </div>
  );
}
