import { Check, ChevronLeft, Circle, MapPin, RotateCw, ScanFace, ScanLine } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router";
import { FaceCapture } from "../../components/FaceCapture";
import { QrScan } from "../../components/QrScan";
import { Alert, Button, ButtonLink, Card, EmptyState, Input, LiveDot, PageHeader, Spinner } from "../../components/ui";
import { cx } from "../../lib/cx";
import { ApiError } from "../../lib/api";
import { useMe } from "../../lib/auth";
import { fmt, minutesLeft } from "../../lib/format";
import { getPosition, type Position } from "../../lib/geo";
import { useCheckIn, useLiveSessions, useMyAttendance } from "../../lib/queries";
import type { CheckInResult, ClassSession } from "../../lib/types";

type Step = "location" | "face" | "scan";

const stepMeta: Record<Step, { label: string; icon: typeof MapPin }> = {
  location: { label: "Location", icon: MapPin },
  face: { label: "Face", icon: ScanFace },
  scan: { label: "Code", icon: ScanLine },
};

function Steps({ steps, current }: { steps: Step[]; current: number }) {
  return (
    <ol className="flex items-center gap-2" aria-label="Check-in steps">
      {steps.map((s, i) => {
        const done = i < current;
        const Icon = done ? Check : stepMeta[s].icon;
        return (
          <li key={s} className="flex items-center gap-2" aria-current={i === current ? "step" : undefined}>
            {i > 0 && <span className={cx("h-px w-6", done || i === current ? "bg-accent" : "bg-line-strong")} />}
            <span
              className={cx(
                "flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px]",
                done && "bg-accent-soft text-accent-ink",
                i === current && "bg-raised font-medium text-fg",
                i > current && "text-fg-3",
              )}
            >
              <Icon className="size-4" strokeWidth={1.5} aria-hidden />
              {stepMeta[s].label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function LocationStep({ session, onDone }: { session: ClassSession; onDone: (p: Position) => void }) {
  const [state, setState] = useState<"idle" | "busy" | "error">("idle");
  const [error, setError] = useState<string | null>(null);

  const locate = async () => {
    setState("busy");
    try {
      onDone(await getPosition());
    } catch (err) {
      setError((err as Error).message);
      setState("error");
    }
  };

  return (
    <div className="flex flex-col items-center gap-4 py-6 text-center">
      <MapPin className="size-8 text-fg-3" strokeWidth={1.5} aria-hidden />
      <div>
        <p className="font-medium text-fg">Confirm you're in the room</p>
        <p className="mt-1 max-w-xs text-[13px] text-fg-2">
          Your location is checked once against the classroom, within {session.radius_m} m. It isn't tracked.
        </p>
      </div>
      {error && <Alert className="max-w-sm">{error}</Alert>}
      <Button variant="primary" size="lg" onClick={locate} loading={state === "busy"}>
        {state === "error" ? "Try again" : "Share location"}
      </Button>
    </div>
  );
}

function ManualCode({ onCode }: { onCode: (code: string) => void }) {
  const [value, setValue] = useState("");
  return (
    <details className="w-full max-w-[320px] text-[13px]">
      <summary className="cursor-pointer text-center text-fg-2 hover:text-fg">Camera not working? Paste the code</summary>
      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (value.trim()) onCode(value.trim());
        }}
      >
        <Input value={value} onChange={(e) => setValue(e.target.value)} placeholder="ps1.…" aria-label="Attendance code" className="font-mono text-[13px]" />
        <Button type="submit">Use</Button>
      </form>
    </details>
  );
}

function Success({ result }: { result: CheckInResult }) {
  return (
    <div className="animate-rise flex flex-col items-center gap-4 py-10 text-center">
      <span className="flex size-14 items-center justify-center rounded-full bg-accent text-on-accent">
        <Check className="size-7" strokeWidth={2} />
      </span>
      <div>
        <p className="text-lg font-medium text-fg">You're marked present</p>
        <p className="mt-1 text-fg-2">
          {result.course_code} · {result.session_title} at <span className="tnum">{fmt.time(result.marked_at)}</span>
        </p>
        {result.distance_m !== null && (
          <p className="mt-1 text-[13px] text-fg-3">{fmt.metres(result.distance_m)} from the classroom point</p>
        )}
      </div>
      <ButtonLink to="/student" variant="secondary">
        Back to today
      </ButtonLink>
    </div>
  );
}

function Flow({ session, onCancel }: { session: ClassSession; onCancel?: () => void }) {
  const me = useMe();
  const steps = useMemo<Step[]>(
    () => [...(session.latitude !== null ? (["location"] as const) : []), ...(session.require_face ? (["face"] as const) : []), "scan"],
    [session],
  );
  const [index, setIndex] = useState(0);
  const [position, setPosition] = useState<Position | null>(null);
  const [face, setFace] = useState<number[] | null>(null);
  const checkIn = useCheckIn();

  const step = steps[index];
  const next = () => setIndex((i) => i + 1);

  const submit = (token: string) =>
    checkIn.mutate({
      token,
      ...(position && { latitude: position.latitude, longitude: position.longitude, accuracy_m: position.accuracy }),
      ...(face && { face_descriptor: face }),
    });

  if (checkIn.isSuccess) return <Success result={checkIn.data} />;

  if (session.require_face && !me.has_face) {
    return (
      <EmptyState
        icon={<ScanFace />}
        title="Register your face first"
        action={
          <ButtonLink to="/student/face" variant="primary">
            Register face
          </ButtonLink>
        }
      >
        This lecture checks your face against the one you registered. It takes about ten seconds.
      </EmptyState>
    );
  }

  const error = checkIn.error instanceof ApiError ? checkIn.error : null;
  // An expired code just needs a rescan; a location or face failure means starting over.
  const retryFromScan = error && /expired|valid PresenSync/i.test(error.message);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="flex items-center gap-2 text-[13px] text-accent-ink">
            <LiveDot /> Closes in {minutesLeft(session.ends_at)} min
          </p>
          <p className="mt-1 font-medium text-fg">
            {session.course_code} · {session.title}
          </p>
        </div>
        <Steps steps={steps} current={checkIn.isPending ? steps.length : index} />
      </div>

      <Card className="px-4 py-6 sm:px-8">
        {checkIn.isPending ? (
          <div className="flex justify-center py-16">
            <Spinner label="Checking with the server" />
          </div>
        ) : error ? (
          <div className="flex flex-col items-center gap-4 py-10 text-center">
            <Circle className="size-8 text-danger" strokeWidth={1.5} aria-hidden />
            <p className="max-w-sm font-medium text-fg">{error.message}</p>
            <Button
              variant="primary"
              icon={<RotateCw className="size-4" />}
              onClick={() => {
                checkIn.reset();
                if (error.status === 409 && /already/i.test(error.message)) return;
                if (!retryFromScan) {
                  setPosition(null);
                  setFace(null);
                  setIndex(0);
                }
              }}
            >
              {retryFromScan ? "Scan again" : "Start over"}
            </Button>
          </div>
        ) : step === "location" ? (
          <LocationStep
            session={session}
            onDone={(p) => {
              setPosition(p);
              next();
            }}
          />
        ) : step === "face" ? (
          <FaceCapture
            onCapture={(d) => {
              setFace(d);
              next();
            }}
          />
        ) : (
          <div className="flex flex-col items-center gap-4">
            <QrScan onCode={submit} />
            <ManualCode onCode={submit} />
          </div>
        )}
      </Card>
      {onCancel && !checkIn.isPending && (
        <button onClick={onCancel} className="flex items-center gap-1 self-start text-[13px] text-fg-2 hover:text-fg">
          <ChevronLeft className="size-4" /> Choose another lecture
        </button>
      )}
    </div>
  );
}

export default function CheckIn() {
  const live = useLiveSessions(15_000);
  const mine = useMyAttendance();
  const [chosen, setChosen] = useState<string | null>(null);

  const open = (live.data ?? []).filter((s) => !mine.data?.recent.some((r) => r.session_id === s.id && r.present));
  const session = open.find((s) => s.id === chosen) ?? (open.length === 1 ? open[0] : undefined);

  // Keep the chosen lecture while the flow runs, even if it gets marked present.
  const [locked, setLocked] = useState<ClassSession | null>(null);
  if (session && !locked) setLocked(session);

  return (
    <>
      <PageHeader title="Check in" description="Location and face come first, then you scan the code on the screen." />
      {live.isPending || mine.isPending ? (
        <Spinner />
      ) : locked ? (
        <Flow
          key={locked.id}
          session={locked}
          onCancel={open.length > 1 ? () => (setLocked(null), setChosen(null)) : undefined}
        />
      ) : open.length === 0 ? (
        <Card>
          <EmptyState
            icon={<ScanLine />}
            title="No lecture is open for check-in"
            action={
              <Button size="sm" onClick={() => live.refetch()} loading={live.isFetching} icon={<RotateCw className="size-4" />}>
                Refresh
              </Button>
            }
          >
            Once your teacher starts attendance it appears here. If you've already checked in, you're done.{" "}
            <Link to="/student" className="text-accent-ink underline underline-offset-2">
              See today
            </Link>
          </EmptyState>
        </Card>
      ) : (
        <Card>
          <p className="px-5 pt-4 pb-2 text-[13px] text-fg-2">More than one lecture is open. Pick yours.</p>
          <ul className="divide-y divide-line">
            {open.map((s) => (
              <li key={s.id}>
                <button
                  onClick={() => setChosen(s.id)}
                  className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left transition-colors duration-150 hover:bg-raised"
                >
                  <span>
                    <span className="block font-medium text-fg">
                      {s.course_code} · {s.course_name}
                    </span>
                    <span className="text-[13px] text-fg-2">
                      {s.title} · closes in {minutesLeft(s.ends_at)} min
                    </span>
                  </span>
                  <LiveDot />
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
