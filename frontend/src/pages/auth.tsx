import { useState, type FormEvent, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { Logo } from "../components/Logo";
import { useToast } from "../components/toast";
import { Alert, Button, Field, Input } from "../components/ui";
import { api, ApiError } from "../lib/api";
import { useAuth } from "../lib/auth";
import { homePath } from "../lib/paths";

function AuthLayout({ title, subtitle, children, footer }: { title: string; subtitle: string; children: ReactNode; footer: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-page">
      <header className="flex h-16 items-center px-6">
        <Link to="/" aria-label="PresenSync home">
          <Logo />
        </Link>
      </header>
      <main className="flex flex-1 items-start justify-center px-4 pt-8 pb-16 sm:pt-16">
        <div className="animate-rise w-full max-w-sm">
          <h1 className="text-2xl leading-8 font-medium text-fg">{title}</h1>
          <p className="mt-1 text-fg-2">{subtitle}</p>
          <div className="mt-8">{children}</div>
          <p className="mt-6 text-[13px] text-fg-2">{footer}</p>
        </div>
      </main>
    </div>
  );
}

const DEMO = [
  { label: "Student", email: "student1@presensync.dev" },
  { label: "Teacher", email: "teacher@presensync.dev" },
  { label: "Admin", email: "admin@presensync.dev" },
];

export function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const user = await login(email.trim(), password);
      navigate(from && from !== "/" ? from : homePath[user.role], { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not sign in");
      setBusy(false);
    }
  };

  return (
    <AuthLayout
      title="Sign in"
      subtitle="Use the email your college registered with PresenSync."
      footer={
        <>
          New student?{" "}
          <Link to="/signup" className="font-medium text-accent-ink hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        {error && <Alert>{error}</Alert>}
        <Field label="Email">
          {(id) => (
            <Input id={id} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          )}
        </Field>
        <Field label="Password">
          {(id) => (
            <Input
              id={id}
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          )}
        </Field>
        <Button type="submit" variant="primary" size="lg" loading={busy} className="mt-2">
          Sign in
        </Button>
      </form>

      {import.meta.env.VITE_SHOW_DEMO !== "false" && (
        <div className="mt-8 rounded-xl border border-line p-4">
          <p className="text-[13px] font-medium text-fg">Demo accounts</p>
          <p className="mt-0.5 text-[13px] text-fg-3">
            Password <span className="font-mono text-fg-2">demo-password</span>, after running the demo seed
          </p>
          <div className="mt-3 flex gap-2">
            {DEMO.map((d) => (
              <Button
                key={d.email}
                size="sm"
                className="flex-1"
                onClick={() => {
                  setEmail(d.email);
                  setPassword("demo-password");
                }}
              >
                {d.label}
              </Button>
            ))}
          </div>
        </div>
      )}
    </AuthLayout>
  );
}

export function Signup() {
  const navigate = useNavigate();
  const { login } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState({ full_name: "", email: "", roll_no: "", password: "" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (form.password.length < 8) {
      setError("Use at least 8 characters for the password");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api.post("/auth/signup", { ...form, email: form.email.trim(), roll_no: form.roll_no || null });
      await login(form.email.trim(), form.password);
      toast("Account created");
      navigate("/student/face", { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not create the account");
      setBusy(false);
    }
  };

  return (
    <AuthLayout
      title="Create a student account"
      subtitle="Teachers get their accounts from a college admin."
      footer={
        <>
          Already registered?{" "}
          <Link to="/login" className="font-medium text-accent-ink hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        {error && <Alert>{error}</Alert>}
        <Field label="Full name">
          {(id) => <Input id={id} autoComplete="name" required value={form.full_name} onChange={set("full_name")} />}
        </Field>
        <Field label="College email">
          {(id) => <Input id={id} type="email" autoComplete="email" required value={form.email} onChange={set("email")} />}
        </Field>
        <Field label="Roll number" hint="Optional. Shown to your teachers in reports.">
          {(id) => <Input id={id} value={form.roll_no} onChange={set("roll_no")} />}
        </Field>
        <Field label="Password" hint="At least 8 characters">
          {(id) => (
            <Input id={id} type="password" autoComplete="new-password" required value={form.password} onChange={set("password")} />
          )}
        </Field>
        <Button type="submit" variant="primary" size="lg" loading={busy} className="mt-2">
          Create account
        </Button>
      </form>
    </AuthLayout>
  );
}
