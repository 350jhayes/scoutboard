import Link from "next/link";
import { buttonClasses } from "@/components/ui/Button";

export default function ReportNotFound() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center py-20 text-center">
      <p className="font-display text-6xl font-bold text-fg-subtle">404</p>
      <h1 className="mt-2 text-2xl">Report not found</h1>
      <p className="mt-2 text-sm text-fg-muted">
        It doesn&apos;t exist, or it&apos;s a draft only its author can see.
      </p>
      <Link href="/reports" className={buttonClasses("primary", "md", "mt-6")}>
        Browse reports
      </Link>
    </div>
  );
}
