import { ChevronLeft, Copy, Download, MapPin, Pencil, Play, RefreshCw, ScanFace, Trash2, Users } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { Modal } from "../../components/Modal";
import { RateBar } from "../../components/Register";
import { StartSessionDialog } from "../../components/StartSessionDialog";
import { useToast } from "../../components/toast";
import { Alert, Avatar, Button, ButtonLink, Card, EmptyState, ErrorState, Field, Input, LiveDot, Skeleton, Spinner, Stat } from "../../components/ui";
import { cx } from "../../lib/cx";
import { download } from "../../lib/api";
import { fmt } from "../../lib/format";
import {
  useCourse,
  useCourseSessions,
  useDeleteCourse,
  useRemoveStudent,
  useReport,
  useRoster,
  useRotateJoinCode,
  useUpdateCourse,
} from "../../lib/queries";
import type { Course, CourseReport } from "../../lib/types";

const THRESHOLD = 75;
type Tab = "register" | "lectures" | "students";

function JoinCode({ course }: { course: Course }) {
  const rotate = useRotateJoinCode(course.id);
  const toast = useToast();
  return (
    <Card className="col-span-3 px-5 py-4 lg:col-span-1">
      <p className="text-[13px] text-fg-2">Join code</p>
      <div className="mt-2 flex items-center gap-2">
        <span className="font-mono text-[22px] leading-none font-medium tracking-[0.08em] text-fg">{course.join_code}</span>
        <button
          onClick={() => navigator.clipboard.writeText(course.join_code ?? "").then(() => toast("Join code copied"))}
          className="ml-auto rounded-md p-1.5 text-fg-3 transition-colors duration-150 hover:bg-raised hover:text-fg"
          aria-label="Copy join code"
          title="Copy"
        >
          <Copy className="size-4" strokeWidth={1.5} />
        </button>
        <button
          onClick={() => {
            if (confirm("Make a new join code? The current one stops working. Enrolled students stay enrolled.")) {
              rotate.mutate(undefined, { onSuccess: () => toast("New join code ready") });
            }
          }}
          className="rounded-md p-1.5 text-fg-3 transition-colors duration-150 hover:bg-raised hover:text-fg"
          aria-label="Make a new join code"
          title="New code"
        >
          <RefreshCw className={cx("size-4", rotate.isPending && "animate-spin")} strokeWidth={1.5} />
        </button>
      </div>
    </Card>
  );
}

/** Students down the side, lectures across the top, one square per mark. */
function RegisterGrid({ report, courseCode }: { report: CourseReport; courseCode: string }) {
  const toast = useToast();
  const sessions = [...report.sessions].reverse().slice(-24);
  const [busy, setBusy] = useState(false);

  if (report.rows.length === 0) {
    return (
      <EmptyState icon={<Users />} title="No students yet">
        Share the join code. Students appear here once they join.
      </EmptyState>
    );
  }
  if (sessions.length === 0) {
    return <EmptyState title="No lectures yet">Start attendance for the first lecture and the register fills in.</EmptyState>;
  }

  return (
    <>
      <div className="flex items-center justify-between gap-3 px-5 pb-3">
        <p className="text-[13px] text-fg-3">
          Last {sessions.length} lectures · amber is below {THRESHOLD}%
        </p>
        <Button
          size="sm"
          icon={<Download className="size-4" />}
          loading={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await download(`/courses/${report.course_id}/report.csv`, `${courseCode}-attendance.csv`);
            } catch (e) {
              toast((e as Error).message, "error");
            } finally {
              setBusy(false);
            }
          }}
        >
          CSV
        </Button>
      </div>
      <div className="overflow-x-auto pb-2">
        <table className="w-full border-separate border-spacing-0 text-sm">
          <thead>
            <tr className="text-[11px] text-fg-3">
              <th className="sticky left-0 z-10 bg-card px-5 py-2 text-left text-[13px] font-normal">Student</th>
              {sessions.map((s) => (
                <th key={s.id} className="px-[3px] py-2 font-normal" title={`${s.title}, ${fmt.day(s.starts_at)}`}>
                  <span className="block w-3.5 font-mono tnum">{new Date(s.starts_at).getDate()}</span>
                </th>
              ))}
              <th className="px-5 py-2 text-right text-[13px] font-normal">Rate</th>
            </tr>
          </thead>
          <tbody>
            {report.rows.map((r) => (
              <RegisterRow key={r.student.id} row={r} sessions={sessions} />
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function RegisterRow({ row, sessions }: { row: CourseReport["rows"][number]; sessions: CourseReport["sessions"] }) {
  const marks = new Set(row.attended_session_ids);
  const low = row.total > 0 && row.percent < THRESHOLD;
  return (
    <tr className="group">
      <td className="sticky left-0 z-10 border-t border-line bg-card px-5 py-2 group-hover:bg-raised">
        <span className="block max-w-44 truncate text-fg">{row.student.full_name}</span>
        <span className="block font-mono text-[11px] text-fg-3">{row.student.roll_no ?? "—"}</span>
      </td>
      {sessions.map((s) => (
        <td key={s.id} className="border-t border-line px-[3px] py-2 group-hover:bg-raised">
          <span
            className={cx(
              "block size-3.5 rounded-[3px]",
              marks.has(s.id) ? "bg-accent" : "border border-line-strong",
            )}
            title={`${s.title}, ${fmt.day(s.starts_at)}: ${marks.has(s.id) ? "present" : "absent"}`}
          />
        </td>
      ))}
      <td className="border-t border-line px-5 py-2 text-right tnum group-hover:bg-raised">
        <span className={low ? "font-medium text-warn" : "text-fg"}>{fmt.percent(row.percent)}</span>
        <span className="ml-1.5 text-[11px] text-fg-3">
          {row.attended}/{row.total}
        </span>
      </td>
    </tr>
  );
}

function EditCourse({ course, open, onClose }: { course: Course; open: boolean; onClose: () => void }) {
  const update = useUpdateCourse(course.id);
  const del = useDeleteCourse();
  const navigate = useNavigate();
  const toast = useToast();
  const [code, setCode] = useState(course.code);
  const [name, setName] = useState(course.name);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    update.mutate({ code, name }, { onSuccess: () => (toast("Course updated"), onClose()) });
  };

  return (
    <Modal open={open} onClose={onClose} title="Edit course">
      <form onSubmit={submit} className="flex flex-col gap-4">
        {(update.error || del.error) && <Alert>{(update.error ?? del.error)!.message}</Alert>}
        <Field label="Course code">
          {(id) => <Input id={id} value={code} onChange={(e) => setCode(e.target.value)} className="font-mono uppercase" />}
        </Field>
        <Field label="Name">{(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
        <div className="mt-1 flex items-center justify-between gap-2">
          <Button
            variant="ghost"
            className="text-danger hover:text-danger"
            icon={<Trash2 className="size-4" />}
            loading={del.isPending}
            onClick={() => {
              if (confirm(`Delete ${course.code} with all its lectures and attendance? This can't be undone.`)) {
                del.mutate(course.id, { onSuccess: () => (toast("Course deleted"), navigate("/teacher/courses")) });
              }
            }}
          >
            Delete
          </Button>
          <div className="flex gap-2">
            <Button onClick={onClose}>Cancel</Button>
            <Button type="submit" variant="primary" loading={update.isPending}>
              Save
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  );
}

export default function CourseDetail() {
  const { courseId = "" } = useParams();
  const course = useCourse(courseId);
  const sessions = useCourseSessions(courseId);
  const report = useReport(courseId);
  const roster = useRoster(courseId);
  const remove = useRemoveStudent(courseId);
  const toast = useToast();
  const [tab, setTab] = useState<Tab>("register");
  const [starting, setStarting] = useState(false);
  const [editing, setEditing] = useState(false);

  if (course.isPending) return <Spinner />;
  if (course.isError) return <ErrorState error={course.error} retry={course.refetch} />;
  const c = course.data;
  const live = sessions.data?.find((s) => s.is_live);
  const below = report.data?.rows.filter((r) => r.total > 0 && r.percent < THRESHOLD).length;

  return (
    <>
      <Link to="/teacher/courses" className="mb-4 inline-flex items-center gap-1 text-[13px] text-fg-2 hover:text-fg">
        <ChevronLeft className="size-4" /> Courses
      </Link>
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="font-mono text-[13px] text-fg-2">{c.code}</p>
          <h1 className="mt-0.5 truncate text-[28px] leading-9 font-medium text-fg">{c.name}</h1>
        </div>
        <div className="flex gap-2">
          <Button onClick={() => setEditing(true)} icon={<Pencil className="size-4" />}>
            Edit
          </Button>
          {live ? (
            <ButtonLink to={`/teacher/sessions/${live.id}`} variant="primary" icon={<LiveDot />}>
              Show live code
            </ButtonLink>
          ) : (
            <Button variant="primary" icon={<Play className="size-4" />} onClick={() => setStarting(true)}>
              Start attendance
            </Button>
          )}
        </div>
      </div>

      <div className="mb-6 grid grid-cols-3 gap-3 lg:grid-cols-4">
        <Stat label="Students" value={c.student_count} />
        <Stat label="Lectures" value={report.data?.total_sessions ?? "–"} />
        <Stat label="Average" value={report.data ? fmt.percent(report.data.average_percent) : "–"} />
        <JoinCode course={c} />
      </div>

      <Card>
        <div className="flex items-center gap-1 border-b border-line px-3 pt-2" role="tablist">
          {(
            [
              ["register", "Register"],
              ["lectures", "Lectures"],
              ["students", "Students"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              role="tab"
              aria-selected={tab === key}
              onClick={() => setTab(key)}
              className={cx(
                "-mb-px border-b-2 px-3 py-2.5 text-sm transition-colors duration-150",
                tab === key ? "border-fg font-medium text-fg" : "border-transparent text-fg-2 hover:text-fg",
              )}
            >
              {label}
            </button>
          ))}
          {below !== undefined && below > 0 && (
            <span className="ml-auto hidden pr-2 text-[13px] whitespace-nowrap text-warn sm:inline">{below} below {THRESHOLD}%</span>
          )}
        </div>

        <div className="pt-4">
          {tab === "register" &&
            (report.isPending ? (
              <div className="px-5 pb-5">
                <Skeleton className="h-40" />
              </div>
            ) : report.isError ? (
              <ErrorState error={report.error} retry={report.refetch} />
            ) : (
              <RegisterGrid report={report.data} courseCode={c.code} />
            ))}

          {tab === "lectures" &&
            (sessions.isPending ? (
              <div className="px-5 pb-5">
                <Skeleton className="h-24" />
              </div>
            ) : !sessions.data?.length ? (
              <EmptyState title="No lectures yet">Start attendance at the beginning of a lecture.</EmptyState>
            ) : (
              <ul className="divide-y divide-line border-t border-line">
                {sessions.data.map((s) => (
                  <li key={s.id}>
                    <Link
                      to={`/teacher/sessions/${s.id}`}
                      className="flex items-center gap-4 px-5 py-3 transition-colors duration-150 hover:bg-raised"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="flex items-center gap-2 text-fg">
                          {s.is_live && <LiveDot />}
                          {s.title}
                        </p>
                        <p className="text-[13px] text-fg-3">{fmt.dayTime(s.starts_at)}</p>
                      </div>
                      <span className="hidden gap-2 text-fg-3 sm:flex">
                        {s.require_face && <ScanFace className="size-4" strokeWidth={1.5} aria-label="Face check" />}
                        {s.latitude !== null && <MapPin className="size-4" strokeWidth={1.5} aria-label="Location check" />}
                      </span>
                      <div className="w-28">
                        <RateBar percent={s.enrolled_count ? (100 * s.present_count) / s.enrolled_count : 0} />
                      </div>
                      <span className="w-14 text-right text-[13px] tnum text-fg">
                        {s.present_count}/{s.enrolled_count}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ))}

          {tab === "students" &&
            (roster.isPending ? (
              <div className="px-5 pb-5">
                <Skeleton className="h-24" />
              </div>
            ) : !roster.data?.length ? (
              <EmptyState icon={<Users />} title="No students yet">
                Students join with the code <span className="font-mono text-fg">{c.join_code}</span>.
              </EmptyState>
            ) : (
              <ul className="divide-y divide-line border-t border-line">
                {roster.data.map(({ student, enrolled_at }) => (
                  <li key={student.id} className="flex items-center gap-3 px-5 py-2.5">
                    <Avatar name={student.full_name} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-fg">{student.full_name}</p>
                      <p className="truncate text-xs text-fg-3">
                        {student.roll_no ? `${student.roll_no} · ` : ""}
                        {student.email}
                      </p>
                    </div>
                    <span className="hidden text-[13px] text-fg-3 sm:block">Joined {fmt.date(enrolled_at)}</span>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        if (confirm(`Remove ${student.full_name} from ${c.code}?`)) {
                          remove.mutate(student.id, { onSuccess: () => toast(`Removed ${student.full_name}`) });
                        }
                      }}
                    >
                      Remove
                    </Button>
                  </li>
                ))}
              </ul>
            ))}
        </div>
      </Card>

      {starting && <StartSessionDialog course={c} open onClose={() => setStarting(false)} />}
      {editing && <EditCourse course={c} open onClose={() => setEditing(false)} />}
    </>
  );
}
