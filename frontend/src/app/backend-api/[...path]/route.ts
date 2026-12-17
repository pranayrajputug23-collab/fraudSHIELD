import { proxyBackendRequest } from "@/lib/server-api";

type RouteContext = { params: Promise<{ path: string[] }> };
async function forward(request: Request, context: RouteContext) {
  return proxyBackendRequest(request, (await context.params).path);
}
export const GET = forward;
export const POST = forward;
export const PATCH = forward;
export const PUT = forward;
export const DELETE = forward;
