import type { Metadata } from "next";
import { cookies } from "next/headers";
import { PageHeader } from "@/app/(app)/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { GradeChip } from "@/components/ui/GradeChip";
import { ROLE_LABELS, permissionsFor } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";
import { GRADE_MAX, GRADE_MIN, gradeTier } from "@/lib/grades";
import { SPORT_COOKIE, SPORT_LABELS, parseSport } from "@/lib/sport";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const [user, cookieStore] = await Promise.all([requireUser(), cookies()]);
  const sport = parseSport(cookieStore.get(SPORT_COOKIE)?.value);
  const grades = Array.from({ length: GRADE_MAX - GRADE_MIN + 1 }, (_, i) => GRADE_MAX - i);

  return (
    <>
      <PageHeader
        title={`${SPORT_LABELS[sport]} War Room`}
        description={`Signed in as ${user.name} · ${ROLE_LABELS[user.role]}`}
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title="Recent reports"
            description="Latest scouting reports across your staff"
          />
          <CardBody>
            <EmptyState
              title="No reports yet"
              description="Scouting reports will show up here once the reports module ships."
            />
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Your access" description="What your role can do" />
          <CardBody>
            <ul className="flex flex-wrap gap-1.5" aria-label="Permissions">
              {permissionsFor(user.role).map((p) => (
                <li key={p}>
                  <Badge>{p}</Badge>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader title="Watchlist" description="Players you're tracking" />
          <CardBody>
            <EmptyState
              title="Watchlist is empty"
              description="Add players from their profile to follow them here."
            />
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Grade scale" description="One 1–10 scale across the app" />
          <CardBody>
            <ul className="space-y-1.5">
              {grades.map((g) => (
                <li key={g} className="flex items-center gap-3 text-sm">
                  <GradeChip value={g} />
                  <span className="text-fg-muted">{gradeTier(g).label}</span>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
      </div>
    </>
  );
}
