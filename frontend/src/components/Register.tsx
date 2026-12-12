import { cx } from "../lib/cx";

/**
 * The register strip: one small square per lecture, filled when present.
 * It reads like a row in a paper attendance register.
 */
export function Register({
  marks,
  size = "md",
  className,
}: {
  marks: { present: boolean; label: string }[];
  size?: "sm" | "md";
  className?: string;
}) {
  const box = size === "sm" ? "size-2.5 rounded-[2px]" : "size-3.5 rounded-[3px]";
  return (
    <ul className={cx("flex flex-wrap gap-1", className)} aria-label="Attendance by lecture">
      {marks.map((m, i) => (
        <li key={i} title={`${m.label}: ${m.present ? "present" : "absent"}`} className="flex">
          <span
            className={cx(box, m.present ? "bg-accent" : "border border-line-strong bg-transparent")}
            aria-hidden
          />
          <span className="sr-only">
            {m.label} {m.present ? "present" : "absent"}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** A thin bar for a percentage. Below the threshold it turns amber. */
export function RateBar({ percent, threshold = 75 }: { percent: number; threshold?: number }) {
  const low = percent < threshold;
  return (
    <div className="relative h-1.5 w-full rounded-full bg-raised" aria-hidden>
      <div
        className={cx("absolute inset-y-0 left-0 rounded-full", low ? "bg-warn" : "bg-accent")}
        style={{ width: `${Math.min(100, Math.max(0, percent))}%` }}
      />
      <div className="absolute -top-0.5 -bottom-0.5 w-px bg-line-strong" style={{ left: `${threshold}%` }} />
    </div>
  );
}
