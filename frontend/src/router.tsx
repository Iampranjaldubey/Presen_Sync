import { lazy, Suspense, type ComponentType } from "react";
import { createBrowserRouter, type RouteObject } from "react-router";
import { AppShell } from "./components/AppShell";
import { FullPageSpinner, GuestOnly, RequireRole } from "./components/guards";
import { Landing } from "./pages/Landing";
import { Login, Signup } from "./pages/auth";
import { NotFound } from "./pages/NotFound";

// Pages behind sign-in load on demand, so the landing page stays small.
function page(load: () => Promise<{ default: ComponentType }>) {
  const Page = lazy(load);
  return (
    <Suspense fallback={<FullPageSpinner />}>
      <Page />
    </Suspense>
  );
}

export const routes: RouteObject[] = [
  { path: "/", element: <Landing /> },
  {
    element: <GuestOnly />,
    children: [
      { path: "/login", element: <Login /> },
      { path: "/signup", element: <Signup /> },
    ],
  },
  {
    element: <RequireRole />,
    children: [
      {
        element: <AppShell />,
        children: [
          { path: "/settings", element: page(() => import("./pages/Settings")) },
          { path: "/announcements", element: page(() => import("./pages/Announcements")) },
          {
            element: <RequireRole roles={["student"]} />,
            children: [
              { path: "/student", element: page(() => import("./pages/student/Home")) },
              { path: "/student/check-in", element: page(() => import("./pages/student/CheckIn")) },
              { path: "/student/courses", element: page(() => import("./pages/student/Courses")) },
              { path: "/student/face", element: page(() => import("./pages/student/FaceEnroll")) },
            ],
          },
          {
            element: <RequireRole roles={["teacher", "admin"]} />,
            children: [
              { path: "/teacher", element: page(() => import("./pages/teacher/Home")) },
              { path: "/teacher/courses", element: page(() => import("./pages/teacher/Courses")) },
              { path: "/teacher/courses/:courseId", element: page(() => import("./pages/teacher/CourseDetail")) },
              { path: "/teacher/sessions/:sessionId", element: page(() => import("./pages/teacher/LiveSession")) },
            ],
          },
          {
            element: <RequireRole roles={["admin"]} />,
            children: [
              { path: "/admin", element: page(() => import("./pages/admin/Overview")) },
              { path: "/admin/users", element: page(() => import("./pages/admin/Users")) },
              { path: "/admin/audit", element: page(() => import("./pages/admin/Audit")) },
            ],
          },
        ],
      },
    ],
  },
  { path: "*", element: <NotFound /> },
];

export const router = createBrowserRouter(routes);
