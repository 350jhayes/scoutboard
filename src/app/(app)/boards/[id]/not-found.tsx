import Link from "next/link";
import { buttonClasses } from "@/components/ui/Button";

export default function BoardNotFound() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center py-20 text-center">
      <p className="font-display text-6xl font-bold text-fg-subtle">404</p>
      <h1 className="mt-2 text-2xl">Board not found</h1>
      <p className="mt-2 text-sm text-fg-muted">It may have been deleted by its owner.</p>
      <Link href="/boards" className={buttonClasses("primary", "md", "mt-6")}>
        All big boards
      </Link>
    </div>
  );
}
