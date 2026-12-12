import { Logo } from "../components/Logo";
import { ButtonLink } from "../components/ui";

export function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-6 px-6 text-center">
      <Logo />
      <div>
        <h1 className="text-xl font-medium text-fg">This page doesn't exist</h1>
        <p className="mt-1 text-fg-2">The link may be old, or the address has a typo.</p>
      </div>
      <ButtonLink to="/" variant="secondary">
        Go to the start page
      </ButtonLink>
    </div>
  );
}
