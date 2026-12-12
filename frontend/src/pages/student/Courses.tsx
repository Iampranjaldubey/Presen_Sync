import { BookOpen } from "lucide-react";
import { useState, type FormEvent } from "react";
import { RateBar } from "../../components/Register";
import { useToast } from "../../components/toast";
import { Alert, Button, Card, CardHeader, EmptyState, ErrorState, Input, PageHeader, Skeleton } from "../../components/ui";
import { fmt } from "../../lib/format";
import { useCourses, useJoinCourse, useLeaveCourse, useMyAttendance } from "../../lib/queries";

export default function StudentCourses() {
  const courses = useCourses();
  const attendance = useMyAttendance();
  const join = useJoinCourse();
  const leave = useLeaveCourse();
  const toast = useToast();
  const [code, setCode] = useState("");

  const submit = (e: FormEvent) => {
    e.preventDefault();
    join.mutate(code.trim().toUpperCase(), {
      onSuccess: (c) => {
        toast(`Joined ${c.code} · ${c.name}`);
        setCode("");
      },
    });
  };

  const rate = (id: string) => attendance.data?.courses.find((c) => c.course_id === id);

  return (
    <>
      <PageHeader title="Courses" />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Card>
          {courses.isPending ? (
            <div className="flex flex-col gap-3 p-5">
              <Skeleton className="h-12" />
              <Skeleton className="h-12" />
            </div>
          ) : courses.isError ? (
            <ErrorState error={courses.error} retry={courses.refetch} />
          ) : courses.data.length === 0 ? (
            <EmptyState icon={<BookOpen />} title="No courses yet">
              Enter the join code your teacher shared to add a course.
            </EmptyState>
          ) : (
            <ul className="divide-y divide-line">
              {courses.data.map((c) => {
                const r = rate(c.id);
                return (
                  <li key={c.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-fg">
                        <span className="font-mono text-[13px] text-fg-2">{c.code}</span>
                        <span className="ml-2 font-medium">{c.name}</span>
                      </p>
                      <p className="mt-0.5 text-[13px] text-fg-3">{c.teacher_name}</p>
                    </div>
                    <div className="flex items-center gap-4 sm:w-56">
                      <div className="flex-1">
                        <RateBar percent={r?.total ? r.percent : 0} />
                      </div>
                      <span className="w-20 text-right text-[13px] tnum text-fg-2">
                        {r?.total ? `${fmt.percent(r.percent)} of ${r.total}` : "No lectures"}
                      </span>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        if (confirm(`Leave ${c.code}? Your past attendance stays on record.`)) {
                          leave.mutate(c.id, { onSuccess: () => toast(`Left ${c.code}`) });
                        }
                      }}
                    >
                      Leave
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card className="self-start">
          <CardHeader title="Join a course" meta="Your teacher shares an 8-character code" />
          <form onSubmit={submit} className="flex flex-col gap-3 px-5 pb-5">
            {join.isError && <Alert>{join.error.message}</Alert>}
            <Input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="e.g. K7MP2QXA"
              aria-label="Join code"
              maxLength={12}
              autoCapitalize="characters"
              className="font-mono uppercase tracking-[0.08em]"
            />
            <Button type="submit" variant="primary" loading={join.isPending} disabled={code.trim().length < 4}>
              Join course
            </Button>
          </form>
        </Card>
      </div>
    </>
  );
}
