import { cx } from "../lib/cx";

/** Mark: three register squares, the last one ticked. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={cx("size-5", className)} aria-hidden>
      <rect x="2" y="9" width="5.5" height="5.5" rx="1.25" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <rect x="9.25" y="9" width="5.5" height="5.5" rx="1.25" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <rect x="16.5" y="9" width="5.5" height="5.5" rx="1.25" className="fill-accent" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cx("inline-flex items-center gap-2 text-[16px] font-semibold text-fg", className)}>
      <LogoMark className="text-fg-2" />
      PresenSync
    </span>
  );
}
