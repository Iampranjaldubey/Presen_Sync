import { CameraOff, Loader2 } from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { averageDescriptor, loadFaceApi, openCamera, sampleFace, stopStream } from "../lib/face";
import { Button } from "./ui";
import { cx } from "../lib/cx";

type Phase = "loading" | "searching" | "blink" | "done" | "error";

const OPEN_EAR = 0.26; // eyes clearly open
const CLOSED_EAR = 0.21; // eyes closed during a blink
const SAMPLES = 4;

/**
 * Opens the front camera, waits for one blink, and returns an averaged
 * descriptor taken from open-eye frames. The blink keeps a printed photo
 * from passing; the actual match is done by the server.
 */
interface Props {
  onCapture: (descriptor: number[]) => void;
  prompt?: string;
}

export function FaceCapture(props: Props) {
  const [attempt, setAttempt] = useState(0);
  return <FaceCaptureInner key={attempt} {...props} onRetry={() => setAttempt((a) => a + 1)} />;
}

// Remounted by key on retry, so the camera effect runs once per attempt.
function FaceCaptureInner({ onCapture, prompt, onRetry }: Props & { onRetry: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [phase, setPhase] = useState<Phase>("loading");
  const [error, setError] = useState<string | null>(null);
  const done = useEffectEvent((d: number[]) => onCapture(d));

  useEffect(() => {
    const video = videoRef.current!;
    let stream: MediaStream | null = null;
    let cancelled = false;
    let timer: number | undefined;

    const samples: number[][] = [];
    let sawOpen = false;
    let sawClosed = false;

    const tick = async () => {
      if (cancelled) return;
      try {
        const s = await sampleFace(video);
        if (cancelled) return;
        if (!s) {
          setPhase("searching");
        } else {
          setPhase("blink");
          if (s.ear > OPEN_EAR) {
            sawOpen = true;
            samples.push(s.descriptor);
            if (samples.length > 8) samples.shift();
            if (sawClosed && samples.length >= SAMPLES) {
              setPhase("done");
              stopStream(stream);
              done(averageDescriptor(samples.slice(-SAMPLES)));
              return;
            }
          } else if (s.ear < CLOSED_EAR && sawOpen) {
            sawClosed = true;
          }
        }
      } catch {
        /* a dropped frame is fine */
      }
      timer = window.setTimeout(tick, 80);
    };

    (async () => {
      try {
        setPhase("loading");
        setError(null);
        const [, s] = await Promise.all([loadFaceApi(), openCamera(video)]);
        stream = s;
        if (cancelled) return stopStream(s);
        setPhase("searching");
        tick();
      } catch (err) {
        if (cancelled) return;
        const name = (err as DOMException)?.name;
        setError(
          name === "NotAllowedError"
            ? "Camera permission was denied. Allow camera access for this site and retry."
            : name === "NotFoundError"
              ? "No camera was found on this device."
              : "The camera or face models could not start. Retry, or use another browser.",
        );
        setPhase("error");
      }
    })();

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      stopStream(stream ?? (video.srcObject as MediaStream | null));
    };
  }, []);

  const message = {
    loading: "Starting the camera",
    searching: "Bring your face into the frame",
    blink: prompt ?? "Now blink once",
    done: "Captured",
    error: error,
  }[phase];

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="relative aspect-[3/4] w-full max-w-[320px] overflow-hidden rounded-2xl bg-sunken sm:aspect-[4/3] sm:max-w-[420px]">
        <video
          ref={videoRef}
          playsInline
          muted
          className={cx("absolute inset-0 size-full -scale-x-100 object-cover", phase === "error" && "hidden")}
        />
        {/* Face guide */}
        {phase !== "error" && (
          <div
            className={cx(
              "pointer-events-none absolute top-1/2 left-1/2 h-[62%] aspect-[3/4] -translate-x-1/2 -translate-y-1/2 rounded-[50%] border-2 transition-colors duration-200",
              phase === "blink" || phase === "done" ? "border-accent" : "border-white/50",
            )}
          />
        )}
        {phase === "loading" && (
          <div className="absolute inset-0 flex items-center justify-center">
            <Loader2 className="size-6 animate-spin text-fg-3" />
          </div>
        )}
        {phase === "error" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-6 text-center">
            <CameraOff className="size-6 text-fg-3" strokeWidth={1.5} />
          </div>
        )}
      </div>
      <p className={cx("min-h-5 text-center text-sm", phase === "error" ? "text-danger" : "text-fg")} aria-live="polite">
        {message}
      </p>
      {phase === "error" && (
        <Button onClick={onRetry} size="sm">
          Retry camera
        </Button>
      )}
    </div>
  );
}
