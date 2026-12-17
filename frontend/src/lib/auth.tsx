"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { api, authApi } from "@/lib/api";
import type { User } from "@/lib/types";

type AuthValue = { user: User | null; loading: boolean; login: (email: string, password: string) => Promise<User>; register: (fullName: string, email: string, password: string) => Promise<void>; logout: () => void; refreshProfile: () => Promise<void> };
const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    api.get<User>("/users/me").then(({ data }) => {
      setUser(data);
    }).catch(() => {
      setUser(null);
    }).finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const onUnauthorized = () => { setUser(null); router.replace("/login?expired=1"); };
    window.addEventListener("fraudshield:unauthorized", onUnauthorized);
    return () => window.removeEventListener("fraudshield:unauthorized", onUnauthorized);
  }, [router]);

  const login = useCallback(async (email: string, password: string) => {
    const { data } = await authApi.post<{ user: User }>("/login", { email, password });
    setUser(data.user);
    return data.user;
  }, []);

  const register = useCallback(async (fullName: string, email: string, password: string) => {
    await authApi.post("/register", { fullName, email, password });
  }, []);

  const logout = useCallback(() => {
    setUser(null);
    void authApi.post("/logout").catch(() => undefined);
    router.replace("/login");
  }, [router]);

  const refreshProfile = useCallback(async () => {
    const { data } = await api.get<User>("/users/me");
    setUser(data);
  }, []);

  const value = useMemo(() => ({ user, loading, login, register, logout, refreshProfile }), [user, loading, login, register, logout, refreshProfile]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used within AuthProvider");
  return value;
}
