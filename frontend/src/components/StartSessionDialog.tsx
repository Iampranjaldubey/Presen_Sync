import { LocateFixed, MapPin } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { Alert, Button, Field, Input, Select, Toggle } from "./ui";
import { Modal } from "./Modal";
import { getPosition, type Position } from "../lib/geo";
import { useCourseSessions, useStartSession } from "../lib/queries";
import type { Course } from "../lib/types";
import { fmt } from "../lib/format";

const durations = [30, 45, 60, 90, 120];

export function StartSessionDialog({ course, open, onClose }: { course: Course; open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const start = useStartSession(course.id);
  const sessions = useCourseSessions(course.id);
  const nextLecture = (sessions.data?.length ?? 0) + 1;
  const [title, setTitle] = useState("");
  const [duration, setDuration] = useState(60);
  const [requireFace, setRequireFace] = useState(true);
  const [useLocation, setUseLocation] = useState(true);
  const [radius, setRadius] = useState(100);
  const [position, setPosition] = useState<Position | null>(null);
  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState<string | null>(null);

  const locate = async () => {
    setLocating(true);
    setLocError(null);
    try {
      setPosition(await getPosition());
    } catch (err) {
      setLocError((err as Error).message);
    } finally {
      setLocating(false);
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    start.mutate(
      {
        title: title.trim() || `Lecture ${nextLecture}`,
        duration_minutes: duration,
        require_face: requireFace,
        ...(useLocation && position
          ? { latitude: position.latitude, longitude: position.longitude, radius_m: radius }
          : {}),
      },
      { onSuccess: (s) => navigate(`/teacher/sessions/${s.id}`) },
    );
  };

  const needsPosition = useLocation && !position;

  return (
    <Modal open={open} onClose={onClose} title="Start attendance" description={`${course.code} · ${course.name}`}>
      <form onSubmit={submit} className="flex flex-col gap-5">
        {start.isError && <Alert>{start.error.message}</Alert>}
        <div className="grid grid-cols-[1fr_120px] gap-3">
          <Field label="Title">{(id) => <Input
                id={id}
                value={title}
                placeholder={sessions.data ? `Lecture ${nextLecture}` : "Lecture"}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={120}
              />}</Field>
          <Field label="Open for">
            {(id) => (
              <Select id={id} value={duration} onChange={(e) => setDuration(Number(e.target.value))}>
                {durations.map((d) => (
                  <option key={d} value={d}>
                    {d} min
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </div>

        <div className="flex flex-col gap-4 rounded-xl border border-line p-4">
          <Toggle
            checked={requireFace}
            onChange={setRequireFace}
            label="Face check"
            description="Students match their registered face before checking in"
          />
          <div className="h-px bg-line" />
          <Toggle
            checked={useLocation}
            onChange={setUseLocation}
            label="Location check"
            description="Only phones near this room can check in"
          />
          {useLocation && (
            <div className="flex flex-col gap-3">
              {position ? (
                <p className="flex items-center gap-2 text-[13px] text-fg-2">
                  <MapPin className="size-4 text-accent" strokeWidth={1.5} aria-hidden />
                  Room pinned, accurate to {fmt.metres(position.accuracy)}
                  <button type="button" onClick={locate} className="ml-auto text-fg-3 underline underline-offset-2 hover:text-fg">
                    Re-pin
                  </button>
                </p>
              ) : (
                <Button type="button" onClick={locate} loading={locating} icon={<LocateFixed className="size-4" />}>
                  Pin this room's location
                </Button>
              )}
              {locError && <Alert>{locError}</Alert>}
              <Field label="Allowed distance" hint="100 m suits most buildings. Raise it for large halls or weak GPS.">
                {(id) => (
                  <div className="flex items-center gap-3">
                    <input
                      id={id}
                      type="range"
                      min={30}
                      max={500}
                      step={10}
                      value={radius}
                      onChange={(e) => setRadius(Number(e.target.value))}
                      className="flex-1 accent-[var(--accent)]"
                    />
                    <span className="w-14 text-right text-[13px] tnum text-fg">{radius} m</span>
                  </div>
                )}
              </Field>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" loading={start.isPending} disabled={needsPosition}>
            Start and show code
          </Button>
        </div>
      </form>
    </Modal>
  );
}
