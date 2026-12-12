import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, ApiError, tokens } from "../lib/api";

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

describe("api client", () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    localStorage.clear();
    tokens.clear();
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("sends the bearer token", async () => {
    tokens.set({ access_token: "A1", refresh_token: "R1", expires_in: 60 });
    fetchMock.mockResolvedValueOnce(json(200, { ok: true }));
    await api.get("/me");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/me");
    expect((init!.headers as Record<string, string>).Authorization).toBe("Bearer A1");
  });

  it("refreshes once on 401 and retries", async () => {
    tokens.set({ access_token: "old", refresh_token: "R1", expires_in: 60 });
    fetchMock
      .mockResolvedValueOnce(json(401, { detail: "Not authenticated" }))
      .mockResolvedValueOnce(json(200, { access_token: "new", refresh_token: "R2", expires_in: 60 }))
      .mockResolvedValueOnce(json(200, { id: 1 }));
    await expect(api.get("/me")).resolves.toEqual({ id: 1 });
    expect(fetchMock.mock.calls[1][0]).toBe("/api/auth/refresh");
    expect((fetchMock.mock.calls[2][1]!.headers as Record<string, string>).Authorization).toBe("Bearer new");
    expect(tokens.refreshToken()).toBe("R2");
  });

  it("shares one refresh between parallel requests", async () => {
    tokens.set({ access_token: "old", refresh_token: "R1", expires_in: 60 });
    fetchMock.mockImplementation(async (url, init) => {
      if (url === "/api/auth/refresh") return json(200, { access_token: "new", refresh_token: "R2", expires_in: 60 });
      const auth = (init!.headers as Record<string, string>).Authorization;
      return auth === "Bearer new" ? json(200, { ok: true }) : json(401, { detail: "expired" });
    });
    await Promise.all([api.get("/a"), api.get("/b"), api.get("/c")]);
    expect(fetchMock.mock.calls.filter(([u]) => u === "/api/auth/refresh")).toHaveLength(1);
  });

  it("signs out when refresh fails", async () => {
    tokens.set({ access_token: "old", refresh_token: "R1", expires_in: 60 });
    const signedOut = vi.fn();
    tokens.onSignedOut(signedOut);
    fetchMock.mockResolvedValueOnce(json(401, {})).mockResolvedValueOnce(json(401, {}));
    await expect(api.get("/me")).rejects.toBeInstanceOf(ApiError);
    expect(signedOut).toHaveBeenCalled();
    expect(tokens.hasSession()).toBe(false);
  });

  it("turns server errors into readable messages", async () => {
    fetchMock.mockResolvedValueOnce(json(403, { detail: "You are 120 m from the classroom." }));
    await expect(api.post("/attendance/check-in")).rejects.toThrow("You are 120 m from the classroom.");

    fetchMock.mockResolvedValueOnce(json(422, { detail: [{ msg: "Value error, latitude and longitude must be given together" }] }));
    await expect(api.post("/x")).rejects.toThrow("latitude and longitude must be given together");

    fetchMock.mockRejectedValueOnce(new TypeError("network"));
    await expect(api.get("/x")).rejects.toThrow("Can't reach the server");
  });
});
