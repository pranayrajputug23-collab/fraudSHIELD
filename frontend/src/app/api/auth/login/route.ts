import { NextResponse } from "next/server";
import { backendUnavailable, requestBackend, setSessionCookie } from "@/lib/server-api";

export async function POST(request: Request) {
  try {
    const upstream = await requestBackend("auth/login", { method: "POST", headers: { "content-type": "application/json", accept: "application/json" }, body: await request.text() });
    const data = await upstream.json().catch(() => null) as { accessToken?: string; user?: unknown } | null;
    if (!upstream.ok) return NextResponse.json(data ?? { message: "Sign in failed" }, { status: upstream.status });
    if (!data?.accessToken || !data.user) return NextResponse.json({ message: "Invalid sign-in response from API" }, { status: 502 });
    const response = NextResponse.json({ user: data.user }, { status: upstream.status });
    setSessionCookie(response, data.accessToken);
    return response;
  } catch (error) {
    return backendUnavailable(error);
  }
}
