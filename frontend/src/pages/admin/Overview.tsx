import { ArrowRight } from "lucide-react";
import { Link } from "react-router";
import { Card, CardHeader, ErrorState, PageHeader, Skeleton, Stat } from "../../components/ui";
import { relative } from "../../lib/format";
import { useAdminStats, useAudit } from "../../lib/queries";
import { AuditList } from "./Audit";

export default function AdminOverview() {
  const stats = useAdminStats();
  const audit = useAudit();
  const s = stats.data;

  return (
    <>
      <PageHeader title="Overview" description="Everyone and everything in this PresenSync install" />
      {stats.isError ? (
        <ErrorState error={stats.error} retry={stats.refetch} />
      ) : (
        <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Students" value={s?.students ?? "–"} />
          <Stat label="Teachers" value={s?.teachers ?? "–"} hint={s ? `${s.admins} admin${s.admins === 1 ? "" : "s"}` : undefined} />
          <Stat label="Lectures, last 7 days" value={s?.sessions_last_7_days ?? "–"} hint={s ? `${s.courses} courses` : undefined} />
          <Stat label="Check-ins, last 7 days" value={s?.checkins_last_7_days ?? "–"} />
        </div>
      )}
      <Card>
        <CardHeader
          title="Recent activity"
          meta={audit.data?.[0] ? `Last change ${relative(audit.data[0].created_at)}` : undefined}
          action={
            <Link to="/admin/audit" className="flex items-center gap-1 text-[13px] text-fg-2 hover:text-fg">
              Full log <ArrowRight className="size-3.5" />
            </Link>
          }
        />
        {audit.isPending ? (
          <div className="px-5 pb-5">
            <Skeleton className="h-40" />
          </div>
        ) : audit.isError ? (
          <ErrorState error={audit.error} retry={audit.refetch} />
        ) : (
          <AuditList entries={audit.data.slice(0, 8)} />
        )}
      </Card>
    </>
  );
}
