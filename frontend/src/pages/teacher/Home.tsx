import { ArrowRight, BookOpen, Plus } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { StartSessionDialog } from "../../components/StartSessionDialog";
import { Button, ButtonLink, Card, CardHeader, EmptyState, ErrorState, LiveDot, PageHeader, Skeleton } from "../../components/ui";
import { useMe } from "../../lib/auth";
import { minutesLeft } from "../../lib/format";
import { useCourses, useLiveSessions } from "../../lib/queries";
import type { Course } from "../../lib/types";

export default function TeacherHome() {
  const me = useMe();
  const live = useLiveSessions(10_000);
  const courses = useCourses();
  const [starting, setStarting] = useState<Course | null>(null);
  const [today] = useState(() => new Intl.DateTimeFormat(undefined, { weekday: "long", day: "numeric", month: "long" }).format(new Date()));
  const liveByCourse = new Map(live.data?.map((s) => [s.course_id, s]));

  return (
    <>
      <PageHeader title={today} description={me.full_name} />

      {live.data && live.data.length > 0 && (
        <div className="mb-6 flex flex-col gap-3">
          {live.data.map((s) => (
            <Link
              key={s.id}
              to={`/teacher/sessions/${s.id}`}
              className="group flex items-center gap-4 rounded-[14px] border border-line bg-card px-5 py-4 shadow-card transition-colors duration-150 hover:bg-raised"
            >
              <LiveDot />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-fg">
                  {s.course_code} · {s.title}
                </p>
                <p className="text-[13px] text-fg-2">Closes in {minutesLeft(s.ends_at)} min</p>
              </div>
              <p className="text-right tnum">
                <span className="text-xl font-medium text-fg">{s.present_count}</span>
                <span className="text-[13px] text-fg-3"> / {s.enrolled_count}</span>
              </p>
              <ArrowRight className="size-4 text-fg-3 transition-transform duration-150 group-hover:translate-x-0.5" />
            </Link>
          ))}
        </div>
      )}

      <Card>
        <CardHeader
          title="Your courses"
          action={
            <ButtonLink to="/teacher/courses" variant="ghost" size="sm">
              Manage
            </ButtonLink>
          }
        />
        {courses.isPending ? (
          <div className="flex flex-col gap-3 px-5 pb-5">
            <Skeleton className="h-12" />
            <Skeleton className="h-12" />
          </div>
        ) : courses.isError ? (
          <ErrorState error={courses.error} retry={courses.refetch} />
        ) : courses.data.length === 0 ? (
          <EmptyState
            icon={<BookOpen />}
            title="Create your first course"
            action={
              <ButtonLink to="/teacher/courses" variant="primary" size="sm" icon={<Plus className="size-4" />}>
                New course
              </ButtonLink>
            }
          >
            Students join with a code, then you start attendance at the beginning of each lecture.
          </EmptyState>
        ) : (
          <ul className="divide-y divide-line">
            {courses.data.map((c) => {
              const ls = liveByCourse.get(c.id);
              return (
                <li key={c.id} className="flex items-center gap-4 px-5 py-3.5">
                  <Link to={`/teacher/courses/${c.id}`} className="min-w-0 flex-1 hover:underline-offset-2">
                    <p className="truncate text-fg">
                      <span className="font-mono text-[13px] text-fg-2">{c.code}</span>
                      <span className="ml-2 font-medium">{c.name}</span>
                    </p>
                    <p className="text-[13px] text-fg-3 tnum">{c.student_count} students</p>
                  </Link>
                  {ls ? (
                    <ButtonLink to={`/teacher/sessions/${ls.id}`} size="sm">
                      Show code
                    </ButtonLink>
                  ) : (
                    <Button size="sm" variant="primary" onClick={() => setStarting(c)}>
                      Start attendance
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {starting && <StartSessionDialog course={starting} open onClose={() => setStarting(null)} />}
    </>
  );
}
