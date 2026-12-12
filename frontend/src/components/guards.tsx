import { Navigate, Outlet, useLocation } from "react-router";
import { useAuth } from "../lib/auth";
import { homePath } from "../lib/paths";
import type { Role } from "../lib/types";
import { Spinner } from "./ui";

export function FullPageSpinner() {
  return (
    <div className="flex min-h-dvh items-center justify-center">
      <Spinner />
    </div>
  );
}

/** Renders child routes only for signed-in users with one of the given roles. */
export function RequireRole({ roles }: { roles?: Role[] }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <FullPageSpinner />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  if (roles && !roles.includes(user.role)) return <Navigate to={homePath[user.role]} replace />;
  return <Outlet />;
}

/** Login and signup pages bounce signed-in users to their home. */
export function GuestOnly() {
  const { user, loading } = useAuth();
  if (loading) return <FullPageSpinner />;
  if (user) return <Navigate to={homePath[user.role]} replace />;
  return <Outlet />;
}
