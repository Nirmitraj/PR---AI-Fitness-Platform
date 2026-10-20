import { auth } from "@clerk/nextjs/server";
const BASE = (process.env.FASTAPI_INTERNAL_URL ?? "http://127.0.0.1:8000").replace(/\/$/, "");
export async function GET() {
  const { userId, getToken } = await auth();
  if (!userId) return Response.json({ error: "Authentication required" }, { status: 401 });
  const token = await getToken();
  if (!token) return Response.json({ error: "Session unavailable" }, { status: 401 });
  try {
    const res = await fetch(`${BASE}/api/v1/perry/conversations`, {headers: {Authorization: `Bearer ${token}`}, cache: "no-store", signal: AbortSignal.timeout(15000)});
    return Response.json(await res.json(), {status: res.status, headers: {"Cache-Control": "private, no-store"}});
  } catch { return Response.json({error:"Conversation service unavailable"}, {status:502}); }
}
