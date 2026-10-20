import { auth } from "@clerk/nextjs/server";
const API_BASE = process.env.FASTAPI_INTERNAL_URL ?? "http://127.0.0.1:8000";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RANGES = new Set(["7", "30", "90", "180", "365", "all"]);
type Ctx = { params: Promise<{ id: string }> };
export async function GET(request: Request, { params }: Ctx) {
  const { id } = await params;
  const range = new URL(request.url).searchParams.get("range") ?? "30";
  if (!UUID.test(id) || !RANGES.has(range)) return Response.json({ error: "Invalid request" }, { status: 400 });
  const { userId, getToken } = await auth();
  if (!userId) return Response.json({ error: "Authentication required" }, { status: 401 });
  const token = await getToken();
  if (!token) return Response.json({ error: "Session unavailable" }, { status: 401 });
  try {
    const url = new URL(`${API_BASE}/api/v1/analytics/exercise-portfolio/${id}`);
    url.searchParams.set("range", range);
    const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
    const result = await response.json().catch(() => ({}));
    return Response.json(result, { status: response.status, headers: { "Cache-Control": "private, no-store" } });
  } catch { return Response.json({ error: "Exercise portfolio unavailable" }, { status: 502 }); }
}
