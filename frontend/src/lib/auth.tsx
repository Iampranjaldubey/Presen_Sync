import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useMemo, type ReactNode } from "react";
import { api, tokens } from "./api";
import type { Me, Tokens } from "./types";

interface AuthValue {
  user: Me | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<Me>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const me = useQuery({
    queryKey: ["me"],
    queryFn: () => api.get<Me>("/me"),
    enabled: tokens.hasSession(),
    retry: false,
    staleTime: 60_000,
  });

  useEffect(() => {
    tokens.onSignedOut(() => {
      qc.setQueryData(["me"], null);
      qc.removeQueries({ predicate: (q) => q.queryKey[0] !== "me" });
    });
  }, [qc]);

  const login = useCallback(
    async (email: string, password: string) => {
      const t = await api.post<Tokens>("/auth/login", { email, password });
      tokens.set(t);
      const user = await api.get<Me>("/me");
      qc.setQueryData(["me"], user);
      return user;
    },
    [qc],
  );

  const logout = useCallback(async () => {
    const rt = tokens.refreshToken();
    tokens.clear();
    if (rt) await api.post("/auth/logout", { refresh_token: rt }).catch(() => undefined);
    qc.clear();
    qc.setQueryData(["me"], null);
  }, [qc]);

  const value = useMemo<AuthValue>(
    () => ({
      user: me.data ?? null,
      loading: tokens.hasSession() && me.isPending,
      login,
      logout,
    }),
    [me.data, me.isPending, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}

/** The signed-in user. Only call inside routes guarded by RequireRole. */
export function useMe(): Me {
  const { user } = useAuth();
  if (!user) throw new Error("useMe called without a signed-in user");
  return user;
}
