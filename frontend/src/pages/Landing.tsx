import { Check, MapPin, QrCode, ScanFace, ShieldCheck } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { Link } from "react-router";
import { Logo } from "../components/Logo";
import { Avatar, ButtonLink } from "../components/ui";
import { cx } from "../lib/cx";
import { useAuth } from "../lib/auth";
import { homePath } from "../lib/paths";

// Plausible preview data for the hero. Rendered with the real components, not a screenshot.
const roster: { name: string; at?: string; dist?: string }[] = [
  { name: "Diya Patel", at: "09:31", dist: "12 m" },
  { name: "Aarav Sharma", at: "09:32", dist: "8 m" },
  { name: "Meera Iyer", at: "09:32", dist: "21 m" },
  { name: "Sara Khan", at: "09:34", dist: "15 m" },
  { name: "Kabir Singh" },
  { name: "Rohan Gupta" },
];

const register = [1, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1, 1];

function Preview() {
  return (
    <div className="relative">
      {/* Teacher's projected session */}
      <div className="overflow-hidden rounded-2xl border border-line bg-card shadow-float">
        <div className="flex items-center gap-2 border-b border-line px-5 py-3">
          <span className="size-2 rounded-full bg-accent" aria-hidden />
          <span className="text-[13px] text-fg">CS301 · Lecture 14</span>
          <span className="ml-auto font-mono text-xs text-fg-3">closes 10:25</span>
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-0">
          <div className="flex flex-col items-center gap-4 border-r border-line p-6">
            <div className="w-full max-w-[200px] rounded-xl bg-white p-3">
              <QRCodeSVG value="ps1.8SVlgQLQQse34xrxl4Z0Qg.119806862.BkSHkDIYWpIxN7gvLIu5ig" size={256} marginSize={0} className="block h-auto w-full" />
            </div>
            <div className="flex w-full max-w-[200px] items-center gap-2">
              <div className="h-1 flex-1 rounded-full bg-raised">
                <div className="h-full w-2/5 rounded-full bg-fg-3" />
              </div>
              <span className="font-mono text-[11px] text-fg-3">new in 6s</span>
            </div>
            <p className="flex items-baseline gap-1.5">
              <span className="text-[32px] leading-none font-medium tnum text-fg">4</span>
              <span className="text-[13px] text-fg-2">of 6 present</span>
            </p>
          </div>
          <ul className="divide-y divide-line">
            {roster.map((r) => (
              <li key={r.name} className="flex items-center gap-2.5 px-4 py-2.5">
                <Avatar name={r.name} className="size-7 text-[11px]" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] text-fg">{r.name}</p>
                  <p className="truncate text-[11px] text-fg-3">{r.at ? `${r.at} · ${r.dist}` : "Not yet"}</p>
                </div>
                <span
                  className={cx(
                    "flex size-5 items-center justify-center rounded-[5px]",
                    r.at ? "bg-accent text-on-accent" : "border border-line-strong",
                  )}
                  aria-hidden
                >
                  {r.at && <Check className="size-3" strokeWidth={2.5} />}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Student's phone, over the end of the roster */}
      <div className="absolute -right-6 -bottom-20 hidden w-[200px] rounded-[28px] border border-line-strong bg-card p-2 shadow-float lg:block">
        <div className="rounded-[20px] bg-page px-4 pt-6 pb-5 text-center">
          <span className="mx-auto flex size-10 items-center justify-center rounded-full bg-accent text-on-accent">
            <Check className="size-5" strokeWidth={2} />
          </span>
          <p className="mt-3 text-[13px] font-medium text-fg">You're marked present</p>
          <p className="mt-0.5 text-[11px] text-fg-2">CS301 · 09:32 · 8 m away</p>
          <div className="mt-4 flex justify-center gap-[3px]" aria-hidden>
            {register.map((p, i) => (
              <span key={i} className={cx("size-2 rounded-[2px]", p ? "bg-accent" : "border border-line-strong")} />
            ))}
          </div>
          <p className="mt-1.5 text-[11px] text-fg-3 tnum">83% this term</p>
        </div>
      </div>
    </div>
  );
}

const checks = [
  {
    icon: QrCode,
    title: "A code that expires in seconds",
    body: "The projected QR is signed by the server and replaced every 15 seconds. A photo sent to the hostel group is useless by the time it arrives.",
  },
  {
    icon: MapPin,
    title: "Inside the room",
    body: "The teacher pins the classroom when attendance starts. Phones further away than the set distance, 100 m by default, are turned down.",
  },
  {
    icon: ScanFace,
    title: "The right face",
    body: "Students register their face once. Each check-in needs a blink and a match against it, checked on the server, so a friend can't scan in for them.",
  },
];

const roles = [
  {
    who: "Students",
    points: ["Check in from the phone in about ten seconds", "See attendance per course against the 75% line", "Join courses with an 8-character code"],
  },
  {
    who: "Teachers",
    points: ["Start attendance and project the code", "Watch the class list fill in, mark anyone by hand", "Export the term's register as CSV"],
  },
  {
    who: "Admins",
    points: ["Create teacher accounts and change roles", "Reset a student's registered face", "Review every change in the audit log"],
  },
];

export function Landing() {
  const { user } = useAuth();

  return (
    <div className="min-h-dvh bg-page">
      <header className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
        <Logo />
        <nav className="flex items-center gap-5 text-sm">
          <a href="#how" className="hidden text-fg-2 hover:text-fg sm:block">
            How it works
          </a>
          {user ? (
            <ButtonLink to={homePath[user.role]} variant="primary" size="sm">
              Open dashboard
            </ButtonLink>
          ) : (
            <>
              <Link to="/login" className="text-fg-2 hover:text-fg">
                Sign in
              </Link>
              <ButtonLink to="/signup" variant="primary" size="sm">
                Create account
              </ButtonLink>
            </>
          )}
        </nav>
      </header>

      <main>
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-6 pt-12 pb-24 lg:min-h-[calc(100dvh-64px)] lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-16 lg:pt-0 lg:pb-24">
          <div className="animate-rise">
            <h1 className="text-[40px] leading-[1.05] font-medium tracking-[-0.02em] text-fg sm:text-[56px] sm:tracking-[-0.03em]">
              Attendance that has to be taken in the room
            </h1>
            <p className="mt-5 max-w-md text-lg leading-7 text-fg-2">
              Students check in with a QR code that changes every 15 seconds, from inside the classroom, with their own face.
              Teachers get the register without calling a single name.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <ButtonLink to={user ? homePath[user.role] : "/signup"} variant="primary" size="lg">
                {user ? "Open dashboard" : "Create a student account"}
              </ButtonLink>
              {!user && (
                <ButtonLink to="/login" variant="secondary" size="lg">
                  Try the demo
                </ButtonLink>
              )}
            </div>
          </div>
          <div className="animate-rise [animation-delay:80ms] lg:pl-6">
            <Preview />
          </div>
        </section>

        <section id="how" className="border-t border-line bg-card">
          <div className="mx-auto max-w-6xl px-6 py-20 sm:py-24">
            <h2 className="max-w-xl text-[28px] leading-9 font-medium text-fg">Three checks, all on the server</h2>
            <p className="mt-2 max-w-xl text-fg-2">
              The phone collects the evidence. The server decides. Nothing the browser says about itself is taken on trust.
            </p>
            <div className="mt-12 grid gap-10 md:grid-cols-3">
              {checks.map((c, i) => (
                <div key={c.title}>
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-xs text-fg-3">0{i + 1}</span>
                    <span className="h-px flex-1 bg-line" />
                    <c.icon className="size-[18px] text-fg-3" strokeWidth={1.5} aria-hidden />
                  </div>
                  <h3 className="mt-5 font-medium text-fg">{c.title}</h3>
                  <p className="mt-2 text-fg-2">{c.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-6 py-20 sm:py-24">
          <div className="grid gap-10 md:grid-cols-3">
            {roles.map((r) => (
              <div key={r.who}>
                <h3 className="font-medium text-fg">{r.who}</h3>
                <ul className="mt-4 flex flex-col gap-3">
                  {r.points.map((p) => (
                    <li key={p} className="flex gap-2.5 text-fg-2">
                      <Check className="mt-0.5 size-4 shrink-0 text-accent" strokeWidth={2} aria-hidden />
                      {p}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <div className="mt-20 flex flex-col items-start gap-6 rounded-2xl border border-line bg-card p-8 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex gap-4">
              <ShieldCheck className="mt-0.5 size-5 shrink-0 text-fg-3" strokeWidth={1.5} aria-hidden />
              <div>
                <p className="font-medium text-fg">No photos are stored</p>
                <p className="mt-1 max-w-lg text-fg-2">
                  The browser turns a face into 128 numbers and sends only those. Location is checked once per check-in and not
                  tracked.
                </p>
              </div>
            </div>
            <ButtonLink to="/login" variant="secondary">
              Sign in
            </ButtonLink>
          </div>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-6 py-8 text-[13px] text-fg-3 sm:flex-row sm:items-center sm:justify-between">
          <Logo className="text-[14px]" />
          <p>Open source · FastAPI, PostgreSQL and React</p>
        </div>
      </footer>
    </div>
  );
}
