const time = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit" });
const day = new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric", month: "short" });
const dayYear = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric" });

export const fmt = {
  time: (iso: string) => time.format(new Date(iso)),
  day: (iso: string) => day.format(new Date(iso)),
  date: (iso: string) => dayYear.format(new Date(iso)),
  dayTime: (iso: string) => `${day.format(new Date(iso))}, ${time.format(new Date(iso))}`,
  percent: (n: number) => `${Math.round(n)}%`,
  metres: (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1)} km` : `${Math.round(n)} m`),
};

/** "in 42 min", "3 h ago" and similar, relative to now. */
export function relative(iso: string, now = Date.now()): string {
  const diff = Math.round((new Date(iso).getTime() - now) / 60_000);
  const abs = Math.abs(diff);
  const text = abs < 1 ? "now" : abs < 60 ? `${abs} min` : abs < 48 * 60 ? `${Math.round(abs / 60)} h` : `${Math.round(abs / 1440)} d`;
  if (text === "now") return "just now";
  return diff > 0 ? `in ${text}` : `${text} ago`;
}

export function minutesLeft(endIso: string, now = Date.now()): number {
  return Math.max(0, Math.ceil((new Date(endIso).getTime() - now) / 60_000));
}

export function initials(name: string): string {
  return name
    .replace(/^(prof|dr|mr|ms|mrs)\.?\s+/i, "")
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}
