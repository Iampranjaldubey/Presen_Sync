import { useState } from "react";
import { ArrowRight, BookOpen, ScanFace, ScanLine } from "lucide-react";
import { Link } from "react-router";
import { RateBar, Register } from "../../components/Register";
import { Alert, ButtonLink, Card, CardHeader, EmptyState, ErrorState, LiveDot, PageHeader, Skeleton } from "../../components/ui";
import { useMe } from "../../lib/auth";
import { fmt, minutesLeft, relative } from "../../lib/format";
import { useAnnouncements, useLiveSessions, useMyAttendance } from "../../lib/queries";

const THRESHOLD = 75;

export default function StudentHome() {
  const me = useMe();
  const live = useLiveSessions();
  const attendance = useMyAttendance();
  const announcements = useAnnouncements();

  const pending = live.data?.filter((s) => !attendance.data?.recent.some((r) => r.session_id === s.id && r.present)) ?? [];
  const [today] = useState(() => new Intl.DateTimeFormat(undefined, { weekday: "long", day: "numeric", month: "long" }).format(new Date()));

  return (
    <>
      <PageHeader title={today} description={me.roll_no ? `${me.full_name} · ${me.roll_no}` : me.full_name} />

      {!me.has_face && (
        <Alert tone="warn" className="mb-6 flex items-center justify-between gap-3">
          <span>Register your face once so you can check in to lectures that need it.</span>
          <Link to="/student/face" className="shrink-0 font-medium underline underline-offset-2">
            Register
          </Link>
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex flex-col gap-6">
          {/* Live lectures: the one thing a student usually opens the app for */}
          {pending.length > 0 ? (
            <div className="flex flex-col gap-3">
              {pending.map((s) => (
                <Card key={s.id} className="animate-rise flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="flex items-center gap-2 text-[13px] text-accent-ink">
                      <LiveDot /> Open now · closes in {minutesLeft(s.ends_at)} min
                    </p>
                    <p className="mt-2 text-lg font-medium text-fg">
                      {s.course_code} · {s.course_name}
                    </p>
                    <p className="text-fg-2">{s.title}</p>
                  </div>
                  <ButtonLink to="/student/check-in" variant="primary" size="lg" icon={<ScanLine className="size-[18px]" />}>
                    Check in
                  </ButtonLink>
                </Card>
              ))}
            </div>
          ) : (
            <Card className="flex items-center justify-between gap-4 p-5">
              <div>
                <p className="font-medium text-fg">No lecture is taking attendance right now</p>
                <p className="mt-0.5 text-[13px] text-fg-2">When your teacher opens one, it shows up here.</p>
              </div>
              <ButtonLink to="/student/check-in" variant="secondary" icon={<ScanLine className="size-4" />}>
                Scan a code
              </ButtonLink>
            </Card>
          )}

          <Card>
            <CardHeader title="Attendance by course" meta={`${THRESHOLD}% is the usual minimum`} />
            {attendance.isPending ? (
              <div className="flex flex-col gap-4 px-5 pb-5">
                <Skeleton className="h-10" />
                <Skeleton className="h-10" />
              </div>
            ) : attendance.isError ? (
              <ErrorState error={attendance.error} retry={attendance.refetch} />
            ) : attendance.data.courses.length === 0 ? (
              <EmptyState
                icon={<BookOpen />}
                title="You haven't joined a course yet"
                action={
                  <ButtonLink to="/student/courses" size="sm" variant="primary">
                    Join with a code
                  </ButtonLink>
                }
              >
                Your teacher shares an 8-character join code in class.
              </EmptyState>
            ) : (
              <ul className="divide-y divide-line">
                {attendance.data.courses.map((c) => (
                  <li key={c.course_id} className="px-5 py-4">
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="min-w-0 truncate text-fg">
                        <span className="font-mono text-[13px] text-fg-2">{c.course_code}</span>
                        <span className="ml-2">{c.course_name}</span>
                      </p>
                      <p className="shrink-0 tnum">
                        <span className={c.total && c.percent < THRESHOLD ? "text-warn font-medium" : "text-fg font-medium"}>
                          {c.total ? fmt.percent(c.percent) : "–"}
                        </span>
                        <span className="ml-2 text-[13px] text-fg-3">
                          {c.attended}/{c.total}
                        </span>
                      </p>
                    </div>
                    <div className="mt-2.5">
                      <RateBar percent={c.total ? c.percent : 0} threshold={THRESHOLD} />
                    </div>
                    <Register
                      size="sm"
                      className="mt-3"
                      marks={attendance.data.recent
                        .filter((r) => r.course_code === c.course_code)
                        .reverse()
                        .map((r) => ({ present: r.present, label: `${r.session_title}, ${fmt.day(r.starts_at)}` }))}
                    />
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <aside className="flex flex-col gap-6">
          {!me.has_face ? null : (
            <Card className="flex items-center gap-3 px-5 py-4">
              <ScanFace className="size-5 text-fg-3" strokeWidth={1.5} aria-hidden />
              <p className="text-[13px] text-fg-2">Face registered. Only an admin can reset it.</p>
            </Card>
          )}
          <Card>
            <CardHeader
              title="Announcements"
              action={
                <Link to="/announcements" className="flex items-center gap-1 text-[13px] text-fg-2 hover:text-fg">
                  All <ArrowRight className="size-3.5" />
                </Link>
              }
            />
            {announcements.isPending ? (
              <div className="px-5 pb-5">
                <Skeleton className="h-16" />
              </div>
            ) : !announcements.data?.length ? (
              <p className="px-5 pb-5 text-[13px] text-fg-3">Nothing posted yet.</p>
            ) : (
              <ul className="divide-y divide-line">
                {announcements.data.slice(0, 3).map((a) => (
                  <li key={a.id} className="px-5 py-3.5">
                    <p className="text-[13px] text-fg-3">
                      {a.course_code ?? "Everyone"} · {relative(a.created_at)}
                    </p>
                    <p className="mt-1 font-medium text-fg">{a.title}</p>
                    <p className="mt-0.5 line-clamp-2 text-[13px] text-fg-2">{a.body}</p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </aside>
      </div>
    </>
  );
}
