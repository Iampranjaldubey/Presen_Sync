import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Register } from "../components/Register";
import { ToastProvider } from "../components/toast";
import { tokens } from "../lib/api";
import { AuthProvider } from "../lib/auth";
import { routes } from "../router";

function renderAt(path: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <QueryClientProvider client={qc}>
      <AuthProvider>
        <ToastProvider>
          <RouterProvider router={router} />
        </ToastProvider>
      </AuthProvider>
    </QueryClientProvider>,
  );
  return router;
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const student = {
  id: "u1",
  email: "student1@presensync.dev",
  full_name: "Aarav Sharma",
  role: "student",
  roll_no: "21CS001",
  is_active: true,
  created_at: "2026-12-01T00:00:00Z",
  has_face: true,
};

describe("routing and auth", () => {
  const fetchMock = vi.fn<typeof fetch>();
  beforeEach(() => {
    localStorage.clear();
    tokens.clear();
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("sends signed-out visitors to the login page", async () => {
    const router = renderAt("/teacher");
    expect(await screen.findByRole("heading", { name: "Sign in" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/login");
  });

  it("shows the server's error on a failed login", async () => {
    fetchMock.mockResolvedValueOnce(json(401, { detail: "Email or password is incorrect" }));
    renderAt("/login");
    await userEvent.type(await screen.findByLabelText("Email"), "x@test.dev");
    await userEvent.type(screen.getByLabelText("Password"), "wrong-password");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Email or password is incorrect");
  });

  it("logs a student in and lands on their home", async () => {
    fetchMock.mockImplementation(async (url) => {
      const u = String(url);
      if (u.endsWith("/auth/login")) return json(200, { access_token: "A", refresh_token: "R", expires_in: 1800 });
      if (u.endsWith("/me")) return json(200, student);
      if (u.endsWith("/sessions/live")) return json(200, []);
      if (u.endsWith("/me/attendance")) return json(200, { courses: [], recent: [] });
      if (u.endsWith("/announcements")) return json(200, []);
      return json(404, { detail: "not mocked" });
    });
    const router = renderAt("/login");
    await userEvent.click(await screen.findByRole("button", { name: "Student" }));
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByText("You haven't joined a course yet")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/student");
  });

  it("keeps students out of teacher pages", async () => {
    tokens.set({ access_token: "A", refresh_token: "R", expires_in: 1800 });
    fetchMock.mockImplementation(async (url) => {
      const u = String(url);
      if (u.endsWith("/me")) return json(200, student);
      if (u.endsWith("/me/attendance")) return json(200, { courses: [], recent: [] });
      return json(200, []);
    });
    const router = renderAt("/teacher/courses");
    await screen.findByText("You haven't joined a course yet");
    expect(router.state.location.pathname).toBe("/student");
  });
});

describe("Register", () => {
  it("labels each lecture for screen readers", () => {
    render(
      <Register
        marks={[
          { present: true, label: "Lecture 1" },
          { present: false, label: "Lecture 2" },
        ]}
      />,
    );
    expect(screen.getByText("Lecture 1 present")).toBeInTheDocument();
    expect(screen.getByText("Lecture 2 absent")).toBeInTheDocument();
  });
});
