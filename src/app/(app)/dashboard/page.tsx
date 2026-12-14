import type { Metadata, Route } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { PageHeader } from "@/app/(app)/PageHeader";
import { ReportMiniTable } from "@/components/reports/ReportMiniTable";
import { ReportStatusBadge } from "@/components/reports/ReportStatusBadge";
import { Badge } from "@/components/ui/Badge";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { GradeChip } from "@/components/ui/GradeChip";
import { Table, TBody, Td, Th, THead, Tr } from "@/components/ui/Table";
import { PERMISSIONS, ROLE_LABELS, can, permissionsFor } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";
import { getWatchlist } from "@/lib/boards/queries";
import { ensureDefaultWatchlist } from "@/lib/boards/service";
import { CONSENSUS_PRECISION, GRADE_MAX, GRADE_MIN, gradeTier } from "@/lib/grades";
import { toFilters } from "@/lib/players/filters";
import { formatRound, fullName } from "@/lib/players/format";
import { listPlayers } from "@/lib/players/queries";
import { toReportFilters } from "@/lib/reports/filters";
import { countReviewQueue, listMyOpenReports, listReports } from "@/lib/reports/queries";
import { SPORT_COOKIE, SPORT_LABELS, parseSport } from "@/lib/sport";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const [user, cookieStore] = await Promise.all([requireUser(), cookies()]);
  const sport = parseSport(cookieStore.get(SPORT_COOKIE)?.value);
  const reviewer = can(user.role, PERMISSIONS.REPORTS_REVIEW);
  const author = can(user.role, PERMISSIONS.REPORTS_CREATE);
  const watcher = can(user.role, PERMISSIONS.WATCHLISTS_MANAGE);
  const [top, queue, queueCount, open, approved, watchlist] = await Promise.all([
    can(user.role, PERMISSIONS.PLAYERS_READ)
      ? listPlayers(toFilters({}, sport), 8).then((r) => r.items)
      : [],
    reviewer ? listReports(user, toReportFilters({ view: "queue" }, sport), 6) : null,
    reviewer ? countReviewQueue(user, sport) : 0,
    !reviewer && author ? listMyOpenReports(user) : null,
    listReports(user, toReportFilters({ status: "approved" }, sport), 6),
    watcher ? ensureDefaultWatchlist(user).then((id) => getWatchlist(user, id)) : null,
  ]);
  const watched = (watchlist?.players ?? [])
    .filter((p) => p.sport === sport)
    .sort((a, b) => (b.grade ?? 0) - (a.grade ?? 0))
    .slice(0, 6);
  const grades = Array.from({ length: GRADE_MAX - GRADE_MIN + 1 }, (_, i) => GRADE_MAX - i);

  return (
    <>
      <PageHeader
        title={`${SPORT_LABELS[sport]} War Room`}
        description={`Signed in as ${user.name} · ${ROLE_LABELS[user.role]}`}
      />

      <div className="grid gap-4 lg:grid-flow-row-dense lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title="Top prospects"
            description={`Highest-graded ${SPORT_LABELS[sport]} players`}
            actions={
              <Link href="/players" className="text-xs text-fg-muted hover:text-fg">
                View all →
              </Link>
            }
          />
          {top.length === 0 ? (
            <CardBody>
              <EmptyState
                title="No players yet"
                description="Run pnpm seed to load the demo draft class."
              />
            </CardBody>
          ) : (
            <Table>
              <caption className="sr-only">Top prospects</caption>
              <THead>
                <tr>
                  <Th className="w-10">#</Th>
                  <Th>Player</Th>
                  <Th>Pos</Th>
                  <Th className="hidden sm:table-cell">School</Th>
                  <Th align="right">Proj</Th>
                  <Th align="right">Grade</Th>
                </tr>
              </THead>
              <TBody>
                {top.map((p, i) => (
                  <Tr key={p.id}>
                    <Td className="text-fg-subtle">{i + 1}</Td>
                    <Td>
                      <Link
                        href={`/players/${p.id}`}
                        className="font-medium text-fg hover:text-accent"
                      >
                        {fullName(p)}
                      </Link>
                    </Td>
                    <Td className="text-fg-muted">{p.position}</Td>
                    <Td className="hidden text-fg-muted sm:table-cell">{p.school.abbr}</Td>
                    <Td align="right" className="text-fg-muted">
                      {p.projectedRound ? formatRound(p.projectedRound) : "–"}
                    </Td>
                    <Td align="right">
                      <GradeChip value={p.grade} precision={CONSENSUS_PRECISION} />
                    </Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
          )}
        </Card>

        {queue && (
          <Card className="lg:col-span-2">
            <CardHeader
              title={`Review queue (${queueCount})`}
              description={`${SPORT_LABELS[sport]} reports waiting for your approval`}
              actions={
                <Link href="/reports?view=queue" className="text-xs text-fg-muted hover:text-fg">
                  Open queue →
                </Link>
              }
            />
            <ReportMiniTable
              caption="Review queue"
              items={queue.items}
              empty={{ title: "Queue is clear", description: "No reports are waiting for review." }}
            />
          </Card>
        )}

        {open && (
          <Card className="lg:col-span-2">
            <CardHeader
              title="Your open reports"
              description="Drafts and reports sent back for revision"
              actions={
                <Link href="/reports?view=mine" className="text-xs text-fg-muted hover:text-fg">
                  All my reports →
                </Link>
              }
            />
            <ReportMiniTable
              caption="Your open reports"
              items={open}
              showStatus
              showAuthor={false}
              empty={{
                title: "Nothing open",
                description: "Start a report from any player's profile.",
              }}
            />
          </Card>
        )}

        <Card className="lg:col-span-2">
          <CardHeader
            title="Recently approved"
            description={`Latest approved ${SPORT_LABELS[sport]} scouting reports`}
            actions={
              <Link href="/reports?status=approved" className="text-xs text-fg-muted hover:text-fg">
                View all →
              </Link>
            }
          />
          <ReportMiniTable
            caption="Recently approved reports"
            items={approved.items}
            empty={{
              title: "No approved reports yet",
              description: "Reports appear here once a GM approves them.",
            }}
          />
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

        {watchlist && (
          <Card className="lg:col-span-2">
            <CardHeader
              title="Your watchlist"
              description={`${SPORT_LABELS[sport]} players you're tracking`}
              actions={
                <Link
                  href={`/watchlists/${watchlist.id}` as Route}
                  className="text-xs text-fg-muted hover:text-fg"
                >
                  Open watchlist →
                </Link>
              }
            />
            {watched.length === 0 ? (
              <CardBody>
                <EmptyState
                  title="Watchlist is empty"
                  description={`Use Watch on any ${SPORT_LABELS[sport]} player's profile to follow them here.`}
                />
              </CardBody>
            ) : (
              <Table>
                <caption className="sr-only">Your watchlist</caption>
                <THead>
                  <tr>
                    <Th>Player</Th>
                    <Th>Pos</Th>
                    <Th>Latest report</Th>
                    <Th align="right">Grade</Th>
                  </tr>
                </THead>
                <TBody>
                  {watched.map((p) => (
                    <Tr key={p.id}>
                      <Td>
                        <Link
                          href={`/players/${p.id}`}
                          className="font-medium text-fg hover:text-accent"
                        >
                          {fullName(p)}
                        </Link>
                      </Td>
                      <Td className="text-fg-muted">{p.position}</Td>
                      <Td>
                        {p.latestReport ? (
                          <ReportStatusBadge status={p.latestReport.status} />
                        ) : (
                          <span className="text-fg-subtle">–</span>
                        )}
                      </Td>
                      <Td align="right">
                        <GradeChip value={p.grade} precision={CONSENSUS_PRECISION} />
                      </Td>
                    </Tr>
                  ))}
                </TBody>
              </Table>
            )}
          </Card>
        )}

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
