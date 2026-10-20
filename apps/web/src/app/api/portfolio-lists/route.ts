import { auth } from "@clerk/nextjs/server";
const API_BASE = process.env.FASTAPI_INTERNAL_URL ?? "http://127.0.0.1:8000";

async function proxy(method: "GET" | "POST", request: Request) {
  const { userId, getToken } = await auth();
  if (!userId) return Response.json({ error: "Authentication required" }, { status: 401 });
  const token = await getToken();
  if (!token) return Response.json({ error: "Session unavailable" }, { status: 401 });
  let body: string | undefined;
  if (method === "POST") {
    try { body = JSON.stringify(await request.json()); }
    catch { return Response.json({ error: "Invalid JSON" }, { status: 400 }); }
  }
  try {
    const upstream = await fetch(`${API_BASE}/api/v1/portfolio-lists`, {
      method,
      headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
      body, cache: "no-store",
    });
    const result = await upstream.json().catch(() => ({}));
    return Response.json(result, { status: upstream.status, headers: { "Cache-Control": "private, no-store" } });
  } catch { return Response.json({ error: "Portfolio lists unavailable" }, { status: 502 }); }
}
export async function GET(request: Request) { return proxy("GET", request); }
export async function POST(request: Request) { return proxy("POST", request); }
