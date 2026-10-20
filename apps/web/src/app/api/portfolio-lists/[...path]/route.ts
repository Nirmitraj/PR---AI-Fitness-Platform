import { auth } from "@clerk/nextjs/server";
const API_BASE = process.env.FASTAPI_INTERNAL_URL ?? "http://127.0.0.1:8000";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Ctx = { params: Promise<{ path: string[] }> };
async function proxy(request: Request, ctx: Ctx, method: "GET" | "POST" | "DELETE") {
  const { path } = await ctx.params;
  const valid = (method === "GET" && path.length === 1 && path[0] === "exercises") ||
    (method === "DELETE" && path.length === 1 && UUID.test(path[0])) ||
    (path.length === 2 && UUID.test(path[0]) && path[1] === "items" && method === "POST") ||
    (path.length === 3 && UUID.test(path[0]) && path[1] === "items" && UUID.test(path[2]) && method === "DELETE");
  if (!valid) return Response.json({ error: "Invalid path" }, { status: 400 });
  const { userId, getToken } = await auth();
  if (!userId) return Response.json({ error: "Authentication required" }, { status: 401 });
  const token = await getToken();
  if (!token) return Response.json({ error: "Session unavailable" }, { status: 401 });
  let body: string | undefined;
  if (method === "POST") {
    try { body = JSON.stringify(await request.json()); }
    catch { return Response.json({ error: "Invalid JSON" }, { status: 400 }); }
  }
  const url = new URL(`${API_BASE}/api/v1/portfolio-lists/${path.join("/")}`);
  if (path[0] === "exercises") {
    url.searchParams.set("search", new URL(request.url).searchParams.get("search")?.slice(0, 100) ?? "");
  }
  try {
    const upstream = await fetch(url, { method, headers: {
      Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}),
    }, body, cache: "no-store" });
    if (upstream.status === 204) return new Response(null, { status: 204 });
    const result = await upstream.json().catch(() => ({}));
    return Response.json(result, { status: upstream.status, headers: { "Cache-Control": "private, no-store" } });
  } catch { return Response.json({ error: "Portfolio lists unavailable" }, { status: 502 }); }
}
export async function GET(request: Request, ctx: Ctx) { return proxy(request, ctx, "GET"); }
export async function POST(request: Request, ctx: Ctx) { return proxy(request, ctx, "POST"); }
export async function DELETE(request: Request, ctx: Ctx) { return proxy(request, ctx, "DELETE"); }
