import { auth } from "@clerk/nextjs/server";

const API_BASE = (process.env.FASTAPI_INTERNAL_URL ?? "http://127.0.0.1:8000").replace(/\/$/, "");

export async function POST(request: Request) {
  const { userId, getToken } = await auth();
  if (!userId) return Response.json({ error: "Authentication required" }, { status: 401 });
  const token = await getToken();
  if (!token) return Response.json({ error: "Session token unavailable" }, { status: 401 });
  try {
    const payload = await request.text();
    if (payload.length > 10000) return Response.json({ error: "Request too large" }, { status: 413 });
    const response = await fetch(`${API_BASE}/api/v1/training-plans/generate/preview`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: payload,
      cache: "no-store",
      signal: AbortSignal.timeout(75000),
    });
    const raw = await response.text();
    try {
      return Response.json(JSON.parse(raw), { status: response.status, headers: { "Cache-Control": "private, no-store" } });
    } catch {
      return Response.json({ error: "Unexpected planning service response" }, { status: 502 });
    }
  } catch (error) {
    console.error("Planner proxy failed", error instanceof Error ? error.name : "unknown");
    return Response.json({ error: "Unable to reach planning service" }, { status: 502 });
  }
}
