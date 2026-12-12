import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { PageHeader } from "@/app/(app)/PageHeader";
import { ReportsClient } from "@/app/(app)/reports/ReportsClient";
import { buttonClasses } from "@/components/ui/Button";
import { PERMISSIONS, can } from "@/lib/auth/roles";
import { requirePermission } from "@/lib/auth/session";
import { parseReportQuery, toReportFilters, type ReportView } from "@/lib/reports/filters";
import { countReviewQueue, listReports } from "@/lib/reports/queries";
import { SPORT_COOKIE, SPORT_LABELS, parseSport } from "@/lib/sport";

export const metadata: Metadata = { title: "Reports" };

/** Filters, sort and page live in the URL; the sport comes from the top-bar toggle. */
export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requirePermission(PERMISSIONS.REPORTS_READ_APPROVED);
  const [params, cookieStore] = await Promise.all([searchParams, cookies()]);
  const sport = parseSport(cookieStore.get(SPORT_COOKIE)?.value);

  const views: ReportView[] = [
    "all",
    ...(can(user.role, PERMISSIONS.REPORTS_CREATE) ? (["mine"] as const) : []),
    ...(can(user.role, PERMISSIONS.REPORTS_REVIEW) ? (["queue"] as const) : []),
  ];
  const parsed = toReportFilters(parseReportQuery(params), sport);
  const filters = views.includes(parsed.view) ? parsed : { ...parsed, view: "all" as const };

  const [result, queueCount] = await Promise.all([
    listReports(user, filters),
    views.includes("queue") ? countReviewQueue(user, sport) : Promise.resolve(null),
  ]);

  return (
    <>
      <PageHeader
        title={`${SPORT_LABELS[sport]} Scouting Reports`}
        description={`${result.total} ${result.total === 1 ? "report" : "reports"}`}
        actions={
          can(user.role, PERMISSIONS.REPORTS_CREATE) && (
            <Link href="/reports/new" className={buttonClasses("primary")}>
              New report
            </Link>
          )
        }
      />
      <ReportsClient
        filters={filters}
        result={result}
        views={views}
        queueCount={queueCount}
        now={new Date().toISOString()}
      />
    </>
  );
}
