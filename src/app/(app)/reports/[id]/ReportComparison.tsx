import Link from "next/link";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { GradeChip } from "@/components/ui/GradeChip";
import { CONSENSUS_PRECISION } from "@/lib/grades";
import { CLASS_LABELS, KEY_MEASUREMENTS, measurementDef } from "@/lib/players/config";
import { formatMeasurement } from "@/lib/players/format";
import type { ReportDetail, ReportPlayerSummary } from "@/lib/reports/queries";

/** Side-by-side: the scouted player next to the comparison the scout chose. */
export function ReportComparison({ report }: { report: ReportDetail }) {
  const { player, comparisonPlayer: comp } = report;
  if (!player || !comp) {
    return (
      <Card>
        <CardHeader title="Player comparison" />
        <CardBody>
          <p className="text-sm text-fg-subtle">No comparison chosen.</p>
        </CardBody>
      </Card>
    );
  }

  const rows: {
    label: string;
    value: (p: ReportPlayerSummary) => React.ReactNode;
    numeric?: boolean;
  }[] = [
    { label: "Position", value: (p) => p.position },
    { label: "School", value: (p) => p.school.abbr },
    { label: "Class", value: (p) => CLASS_LABELS[p.classYear] },
    ...KEY_MEASUREMENTS[player.sport].map((key) => {
      const def = measurementDef(player.sport, key)!;
      return {
        label: def.label,
        numeric: true,
        value: (p: ReportPlayerSummary) => formatMeasurement(p.keyMeasurements[key], def.format),
      };
    }),
    {
      label: "Consensus",
      numeric: true,
      value: (p) => <GradeChip value={p.grade} precision={CONSENSUS_PRECISION} />,
    },
  ];

  return (
    <Card>
      <CardHeader title="Player comparison" description={report.comparisonNote || undefined} />
      <table className="w-full text-sm">
        <caption className="sr-only">
          {player.name} compared with {comp.name}
        </caption>
        <thead>
          <tr className="border-b border-line text-xs text-fg-muted">
            <th scope="col" className="px-4 py-2 text-left font-medium">
              <span className="sr-only">Attribute</span>
            </th>
            <th scope="col" className="px-2 py-2 text-right font-medium text-fg">
              {player.name}
            </th>
            <th scope="col" className="px-4 py-2 text-right font-medium">
              <Link href={`/players/${comp.id}`} className="hover:text-accent">
                {comp.name}
              </Link>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label} className="border-b border-line last:border-0">
              <th scope="row" className="px-4 py-1.5 text-left font-normal text-fg-muted">
                {row.label}
              </th>
              <td
                data-numeric={row.numeric || undefined}
                className="px-2 py-1.5 text-right text-fg"
              >
                {row.value(player)}
              </td>
              <td
                data-numeric={row.numeric || undefined}
                className="px-4 py-1.5 text-right text-fg"
              >
                {row.value(comp)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
