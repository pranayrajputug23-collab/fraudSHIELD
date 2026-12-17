import "server-only";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

export const SESSION_COOKIE = "fraudshield_session";
const configuredBase = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3100/api";
const parsedBase = new URL(configuredBase.trim());
if (parsedBase.protocol !== "http:" && parsedBase.protocol !== "https:") throw new Error("NEXT_PUBLIC_API_URL must use HTTP or HTTPS");
const baseSegments = parsedBase.pathname.split("/").filter(Boolean).filter((part) => part.toLowerCase() !== "api");
parsedBase.pathname = `/${[...baseSegments, "api"].join("/")}`;
parsedBase.search = "";
parsedBase.hash = "";
const API_BASE = parsedBase.toString().replace(/\/$/, "");

export async function requestBackend(path: string, init: RequestInit = {}) {
  const normalizedPath = path.replace(/^\/+/, "").replace(/^api(?:\/|$)/i, "");
  return fetch(`${API_BASE}/${normalizedPath}`, { ...init, cache: "no-store", signal: init.signal ?? AbortSignal.timeout(20000) });
}

export function backendUnavailable(error: unknown) {
  const timedOut = error instanceof Error && error.name === "TimeoutError";
  return NextResponse.json(
    { statusCode: timedOut ? 504 : 502, message: timedOut ? "FraudShield API request timed out" : "FraudShield API is unavailable" },
    { status: timedOut ? 504 : 502 },
  );
}

export async function proxyBackendRequest(request: Request, path: string[]) {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const headers = new Headers();
  const contentType = request.headers.get("content-type");
  const accept = request.headers.get("accept");
  if (contentType) headers.set("content-type", contentType);
  if (accept) headers.set("accept", accept);
  if (token) headers.set("authorization", `Bearer ${token}`);
  const incoming = new URL(request.url);
  try {
    const upstream = await requestBackend(`${path.map(encodeURIComponent).join("/")}${incoming.search}`, {
      method: request.method,
      headers,
      ...(["GET", "HEAD"].includes(request.method) ? {} : { body: await request.arrayBuffer() }),
    });
    const responseHeaders = new Headers();
    const responseType = upstream.headers.get("content-type");
    if (responseType) responseHeaders.set("content-type", responseType);
    const response = new NextResponse(upstream.body, { status: upstream.status, headers: responseHeaders });
    if (upstream.status === 401) response.cookies.delete(SESSION_COOKIE);
    return response;
  } catch (error) {
    return backendUnavailable(error);
  }
}

export function setSessionCookie(response: NextResponse, token: string) {
  response.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
  });
}

export function clearSessionCookie(response: NextResponse) {
  response.cookies.set(SESSION_COOKIE, "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 0 });
}
