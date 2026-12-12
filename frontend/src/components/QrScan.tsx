import { CameraOff, Loader2 } from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Button } from "./ui";
import { cx } from "../lib/cx";

/** Scans with the rear camera and calls onCode once with the first PresenSync code it sees. */
interface Props {
  onCode: (code: string) => void;
}

export function QrScan(props: Props) {
  const [attempt, setAttempt] = useState(0);
  return <QrScanInner key={attempt} {...props} onRetry={() => setAttempt((a) => a + 1)} />;
}

function QrScanInner({ onCode, onRetry }: Props & { onRetry: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<"starting" | "scanning" | "error">("starting");
  const [error, setError] = useState<string | null>(null);
  const emit = useEffectEvent((code: string) => onCode(code));

  useEffect(() => {
    let cancelled = false;
    let scanner: import("qr-scanner").default | null = null;

    (async () => {
      setState("starting");
      try {
        const { default: QrScanner } = await import("qr-scanner");
        if (cancelled || !videoRef.current) return;
        let fired = false;
        scanner = new QrScanner(
          videoRef.current,
          (result) => {
            if (fired || !result.data.startsWith("ps1.")) return;
            fired = true;
            navigator.vibrate?.(30);
            scanner?.stop();
            emit(result.data);
          },
          { preferredCamera: "environment", maxScansPerSecond: 8, returnDetailedScanResult: true },
        );
        await scanner.start();
        if (!cancelled) setState("scanning");
      } catch (err) {
        if (cancelled) return;
        const msg = String(err);
        setError(
          /denied|NotAllowed/i.test(msg)
            ? "Camera permission was denied. Allow camera access for this site and retry."
            : /camera not found|NotFound/i.test(msg)
              ? "No camera was found. Paste the code below instead."
              : "The camera could not start. Retry, or paste the code below.",
        );
        setState("error");
      }
    })();

    return () => {
      cancelled = true;
      scanner?.destroy();
    };
  }, []);

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="relative aspect-square w-full max-w-[320px] overflow-hidden rounded-2xl bg-sunken">
        <video ref={videoRef} playsInline muted className={cx("absolute inset-0 size-full object-cover", state === "error" && "hidden")} />
        {state !== "error" && (
          <div className="pointer-events-none absolute inset-[14%] rounded-xl border-2 border-white/60" aria-hidden />
        )}
        {state === "starting" && (
          <div className="absolute inset-0 flex items-center justify-center">
            <Loader2 className="size-6 animate-spin text-fg-3" />
          </div>
        )}
        {state === "error" && (
          <div className="absolute inset-0 flex items-center justify-center">
            <CameraOff className="size-6 text-fg-3" strokeWidth={1.5} />
          </div>
        )}
      </div>
      <p className={cx("text-center text-sm", state === "error" ? "text-danger" : "text-fg")} aria-live="polite">
        {state === "error" ? error : "Point your camera at the code on the screen"}
      </p>
      {state === "error" && (
        <Button size="sm" onClick={onRetry}>
          Retry camera
        </Button>
      )}
    </div>
  );
}
