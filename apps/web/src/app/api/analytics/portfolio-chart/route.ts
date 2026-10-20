
import { auth } from "@clerk/nextjs/server";
import { NextRequest } from "next/server";

const API_BASE =
  process.env.FASTAPI_INTERNAL_URL ??
  "http://127.0.0.1:8000";

const ALLOWED_RANGES = new Set([
  "7",
  "30",
  "90",
  "180",
  "365",
  "all",
]);

export async function GET(request: NextRequest) {
  const { userId, getToken } = await auth();

  if (!userId) {
    return Response.json(
      { error: "Authentication required" },
      { status: 401 }
    );
  }

  const range =
    request.nextUrl.searchParams.get("range") ?? "30";

  if (!ALLOWED_RANGES.has(range)) {
    return Response.json(
      { error: "Invalid date range" },
      { status: 400 }
    );
  }

  const token = await getToken();

  if (!token) {
    return Response.json(
      { error: "Session unavailable" },
      { status: 401 }
    );
  }

  try {
    const url = new URL(
      `${API_BASE}/api/v1/analytics/portfolio-chart`
    );
    url.searchParams.set("range", range);

    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
      cache: "no-store",
    });

    const result = await response.json();

    return Response.json(result, {
      status: response.status,
      headers: {
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    return Response.json(
      { error: "Analytics service unavailable" },
      { status: 502 }
    );
  }
}
