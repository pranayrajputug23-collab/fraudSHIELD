import { NextResponse } from "next/server";
import { backendUnavailable, requestBackend } from "@/lib/server-api";

export async function POST(request: Request) {
  try {
    const upstream = await requestBackend("auth/register", { method: "POST", headers: { "content-type": "application/json", accept: "application/json" }, body: await request.text() });
    const body = await upstream.text();
    return new NextResponse(body, { status: upstream.status, headers: { "content-type": upstream.headers.get("content-type") ?? "application/json" } });
  } catch (error) {
    return backendUnavailable(error);
  }
}
