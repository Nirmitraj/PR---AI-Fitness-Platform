
import { auth } from "@clerk/nextjs/server";
import { NextRequest } from "next/server";

const API_BASE =
  process.env.FASTAPI_INTERNAL_URL ??
  "http://127.0.0.1:8000";

export async function GET(
  request: NextRequest,
  context: {
    params: Promise<{ path: string[] }>;
  }
) {
  const { userId, getToken } = await auth();

  if (!userId) {
    return Response.json(
      { error: "Authentication required" },
      { status: 401 }
    );
  }

  const token = await getToken();

  if (!token) {
    return Response.json(
      { error: "Session unavailable" },
      { status: 401 }
    );
  }

  const { path } = await context.params;

  // Allow only supported read-only paths.
  const isHistoryList =
    path.length === 1 && path[0] === "history";

  const isRecords =
    path.length === 1 && path[0] === "records";

  const isHistoryDetail =
    path.length === 2 &&
    path[0] === "history" &&
    /^[0-9a-f-]{36}$/i.test(path[1]);

  if (!isHistoryList && !isRecords && !isHistoryDetail) {
    return Response.json(
      { error: "Not found" },
      { status: 404 }
    );
  }

  const url = new URL(
    `${API_BASE}/api/v1/workout-insights/${path.join("/")}`
  );

  if (isHistoryList) {
    const limit = request.nextUrl.searchParams.get("limit");
    const offset = request.nextUrl.searchParams.get("offset");

    if (limit) url.searchParams.set("limit", limit);
    if (offset) url.searchParams.set("offset", offset);
  }

  try {
    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
      cache: "no-store",
    });

    const data = await response.json();

    return Response.json(data, {
      status: response.status,
      headers: {
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    return Response.json(
      { error: "Workout service unavailable" },
      { status: 502 }
    );
  }
}
