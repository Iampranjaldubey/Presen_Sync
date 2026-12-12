import { ScrollText } from "lucide-react";
import { Card, EmptyState, ErrorState, PageHeader, Skeleton } from "../../components/ui";
import { fmt } from "../../lib/format";
import { useAudit } from "../../lib/queries";
import type { AuditEntry } from "../../lib/types";

const labels: Record<string, string> = {
  "user.created": "created an account",
  "user.role_changed": "changed a role",
  "user.activated": "reactivated an account",
  "user.deactivated": "deactivated an account",
  "user.password_changed": "changed their password",
  "course.created": "created a course",
  "course.deleted": "deleted a course",
  "course.student_removed": "removed a student from a course",
  "session.started": "started attendance",
  "session.closed": "closed attendance",
  "attendance.manual_mark": "marked a student by hand",
  "attendance.removed": "removed an attendance mark",
  "attendance.face_mismatch": "failed a face check",
  "face.enrolled": "registered their face",
  "face.reset": "reset a registered face",
  "announcement.created": "posted an announcement",
  "auth.refresh_reuse": "reused an old sign-in token, so all their sessions were ended",
};

const flagged = new Set(["attendance.face_mismatch", "auth.refresh_reuse"]);

function detail(e: AuditEntry): string | null {
  const d = e.details;
  if (e.action === "user.role_changed") return `${d.old} → ${d.new}`;
  if (e.action === "user.created") return `${d.email} as ${d.role}`;
  if (typeof d.code === "string") return d.code;
  if (typeof d.course === "string") return d.course;
  if (typeof d.title === "string") return d.title;
  if (typeof d.distance === "number") return `distance ${d.distance}`;
  return null;
}

export function AuditList({ entries }: { entries: AuditEntry[] }) {
  if (entries.length === 0) return <EmptyState icon={<ScrollText />} title="Nothing logged yet" />;
  return (
    <ul className="divide-y divide-line border-t border-line">
      {entries.map((e) => {
        const extra = detail(e);
        return (
          <li key={e.id} className="flex items-baseline gap-4 px-5 py-2.5 text-sm">
            <span className="w-36 shrink-0 whitespace-nowrap font-mono text-xs tnum text-fg-3">{fmt.dayTime(e.created_at)}</span>
            <p className="min-w-0 flex-1 text-fg-2">
              <span className="text-fg">{e.actor_name ?? "Deleted user"}</span> {labels[e.action] ?? e.action}
              {extra && <span className="text-fg-3"> · {extra}</span>}
            </p>
            {flagged.has(e.action) && <span className="size-1.5 shrink-0 self-center rounded-full bg-warn" title="Worth a look" />}
          </li>
        );
      })}
    </ul>
  );
}

export default function AuditPage() {
  const audit = useAudit();
  return (
    <>
      <PageHeader title="Audit log" description="Last 100 changes. Amber dots mark failed face checks and suspected token theft." />
      <Card className="pt-1">
        {audit.isPending ? (
          <div className="p-5">
            <Skeleton className="h-64" />
          </div>
        ) : audit.isError ? (
          <ErrorState error={audit.error} retry={audit.refetch} />
        ) : (
          <AuditList entries={audit.data} />
        )}
      </Card>
    </>
  );
}
