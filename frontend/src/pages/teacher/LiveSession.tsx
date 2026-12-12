import { ChevronLeft, Maximize2, Minimize2, ScanFace, MapPin, Square, UserCheck } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router";
import { useToast } from "../../components/toast";
import { Avatar, Badge, Button, Card, CardHeader, ErrorState, LiveDot, Skeleton, Spinner } from "../../components/ui";
import { cx } from "../../lib/cx";
import { fmt, minutesLeft } from "../../lib/format";
import { useCloseSession, useMarkStudent, useQr, useSession, useSessionRows } from "../../lib/queries";

function useNow(ms = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

/** The projected code with a thin bar that runs down until it rotates. */
function LiveCode({ sessionId, big }: { sessionId: string; big: boolean }) {
  const qr = useQr(sessionId, true);
  const now = useNow(250);
  const fetchedAt = qr.dataUpdatedAt;

  if (qr.isError) return <ErrorState error={qr.error} retry={qr.refetch} />;
  if (!qr.data) return <Skeleton className="aspect-square w-full max-w-[360px] rounded-xl" />;

  const left = Math.max(0, qr.data.expires_in - (now - fetchedAt) / 1000);
  const fraction = left / qr.data.rotation_seconds;

  return (
    <div className="flex w-full flex-col items-center gap-4">
      {/* Always dark-on-white so phones can read it, in either theme */}
      <div className={cx("rounded-2xl bg-white p-4", big ? "w-[min(72vh,90vw)]" : "w-full max-w-[360px]")}>
        <QRCodeSVG value={qr.data.token} size={512} level="M" marginSize={0} className="block h-auto w-full" />
      </div>
      <div className={cx("flex w-full items-center gap-3", big ? "max-w-[min(72vh,90vw)]" : "max-w-[360px]")}>
        <div className="h-1 flex-1 overflow-hidden rounded-full bg-raised" aria-hidden>
          <div className="h-full rounded-full bg-fg-3 transition-[width] duration-200 ease-linear" style={{ width: `${fraction * 100}%` }} />
        </div>
        <span className="w-20 text-right font-mono text-xs tnum text-fg-3">new in {Math.ceil(left)}s</span>
      </div>
    </div>
  );
}

export default function LiveSession() {
  const { sessionId = "" } = useParams();
  const session = useSession(sessionId, 10_000);
  const isLive = session.data?.is_live ?? false;
  const rows = useSessionRows(sessionId, isLive ? 4000 : false);
  const close = useCloseSession(sessionId);
  const mark = useMarkStudent(sessionId);
  const toast = useToast();
  const now = useNow(15_000);
  const stage = useRef<HTMLDivElement>(null);
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement === stage.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  if (session.isPending) return <Spinner />;
  if (session.isError) return <ErrorState error={session.error} retry={session.refetch} />;
  const s = session.data;

  const present = rows.data?.filter((r) => r.present).length ?? s.present_count;
  const total = rows.data?.length ?? s.enrolled_count;
  const sorted = [...(rows.data ?? [])].sort(
    (a, b) => Number(b.present) - Number(a.present) || (b.marked_at ?? "").localeCompare(a.marked_at ?? ""),
  );

  const toggleFullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else stage.current?.requestFullscreen().catch(() => toast("Fullscreen isn't available here", "error"));
  };

  return (
    <>
      <Link
        to={`/teacher/courses/${s.course_id}`}
        className="mb-4 inline-flex items-center gap-1 text-[13px] text-fg-2 hover:text-fg"
      >
        <ChevronLeft className="size-4" /> {s.course_code} · {s.course_name}
      </Link>

      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-[28px] leading-9 font-medium text-fg">{s.title}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-fg-2">
            {isLive ? (
              <span className="flex items-center gap-2 text-accent-ink">
                <LiveDot /> Open · closes in {minutesLeft(s.ends_at, now)} min
              </span>
            ) : (
              <span>Closed at {fmt.time(s.ends_at)}</span>
            )}
            <span className="text-fg-3">Started {fmt.dayTime(s.starts_at)}</span>
          </p>
        </div>
        {isLive && (
          <div className="flex gap-2">
            <Button onClick={toggleFullscreen} icon={<Maximize2 className="size-4" />}>
              Present
            </Button>
            <Button
              variant="danger"
              loading={close.isPending}
              icon={<Square className="size-3.5" />}
              onClick={() => {
                if (confirm("Close attendance? Students won't be able to check in after this.")) {
                  close.mutate(undefined, { onSuccess: () => toast("Attendance closed") });
                }
              }}
            >
              Close attendance
            </Button>
          </div>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,400px)]">
        {/* The stage: what the room sees. Goes fullscreen when presenting. */}
        <Card className="flex flex-col items-center justify-center p-6 sm:p-10">
          <div
            ref={stage}
            className={cx("flex w-full flex-col items-center gap-6", fullscreen && "h-full justify-center bg-page p-8")}
          >
            {fullscreen && (
              <p className="text-2xl font-medium text-fg">
                {s.course_code} · {s.title}
              </p>
            )}
            {isLive ? (
              <LiveCode sessionId={s.id} big={fullscreen} />
            ) : (
              <div className="py-16 text-center">
                <p className="font-medium text-fg">Attendance is closed</p>
                <p className="mt-1 text-[13px] text-fg-2">You can still mark students by hand from the list.</p>
              </div>
            )}
            <div className={cx("flex items-baseline gap-2", fullscreen && "text-xl")}>
              <span className={cx("font-medium tnum text-fg", fullscreen ? "text-6xl" : "text-[40px] leading-none")}>{present}</span>
              <span className="text-fg-2 tnum">of {total} present</span>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              {s.require_face && (
                <Badge>
                  <ScanFace className="size-3.5" strokeWidth={1.5} /> Face check
                </Badge>
              )}
              {s.latitude !== null && (
                <Badge>
                  <MapPin className="size-3.5" strokeWidth={1.5} /> Within {s.radius_m} m
                </Badge>
              )}
            </div>
            {fullscreen && (
              <Button onClick={toggleFullscreen} variant="ghost" icon={<Minimize2 className="size-4" />}>
                Exit fullscreen
              </Button>
            )}
          </div>
        </Card>

        <Card className="self-start">
          <CardHeader title="Class list" meta="Updates every few seconds" />
          {rows.isPending ? (
            <div className="flex flex-col gap-2 px-5 pb-5">
              {Array.from({ length: 5 }, (_, i) => (
                <Skeleton key={i} className="h-10" />
              ))}
            </div>
          ) : rows.isError ? (
            <ErrorState error={rows.error} retry={rows.refetch} />
          ) : sorted.length === 0 ? (
            <p className="px-5 pb-5 text-[13px] text-fg-3">No students are enrolled yet. Share the course join code.</p>
          ) : (
            <ul className="max-h-[560px] divide-y divide-line overflow-y-auto">
              {sorted.map((r) => (
                <li key={r.student.id} className="flex items-center gap-3 px-5 py-2.5">
                  <Avatar name={r.student.full_name} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm text-fg">{r.student.full_name}</p>
                    <p className="truncate text-xs text-fg-3">
                      {r.present
                        ? `${r.method === "manual" ? "Marked by you" : "Checked in"} at ${fmt.time(r.marked_at!)}${
                            r.distance_m !== null ? ` · ${fmt.metres(r.distance_m)}` : ""
                          }`
                        : (r.student.roll_no ?? "Not yet")}
                    </p>
                  </div>
                  <button
                    onClick={() => mark.mutate({ studentId: r.student.id, present: !r.present })}
                    aria-pressed={r.present}
                    aria-label={`${r.present ? "Unmark" : "Mark"} ${r.student.full_name}`}
                    title={r.present ? "Mark absent" : "Mark present"}
                    className={cx(
                      "flex size-8 items-center justify-center rounded-lg transition-colors duration-150",
                      r.present ? "bg-accent text-on-accent hover:bg-accent-hover" : "border border-line-strong text-fg-3 hover:bg-raised hover:text-fg",
                    )}
                  >
                    <UserCheck className="size-4" strokeWidth={1.5} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
