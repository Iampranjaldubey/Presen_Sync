import { Link } from "react-router";
import { Logo } from "../components/Logo";
import { ButtonLink } from "../components/ui";
import { useAuth } from "../lib/auth";
import { homePath } from "../lib/paths";

export function Landing() {
  const { user } = useAuth();
  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
        <Logo />
        <nav className="flex items-center gap-4 text-sm">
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
      <main className="mx-auto max-w-6xl px-6 pt-24">
        <h1 className="max-w-2xl text-5xl leading-[1.05] font-medium tracking-[-0.02em] text-fg">
          Lecture attendance that can't be marked from the hostel
        </h1>
      </main>
    </div>
  );
}
