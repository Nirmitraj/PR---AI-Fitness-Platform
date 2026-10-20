import "server-only";

import { auth } from "@clerk/nextjs/server";

const API_BASE = (
  process.env.FASTAPI_INTERNAL_URL ??
  "http://127.0.0.1:8000"
).replace(/\/$/, "");

export async function perryBackendGet(path: string): Promise<Response> {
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
      { error: "Session token unavailable" },
      { status: 401 }
    );
  }

  try {
    const response = await fetch(
      `${API_BASE}/api/v1/perry/tools/${path}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
        },
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
      }
    );

    const raw = await response.text();

    let data: unknown;

    try {
      data = JSON.parse(raw);
    } catch {
      console.error(
        "[Perry] Non-JSON FastAPI response:",
        response.status
      );

      return Response.json(
        { error: "Unexpected backend response" },
        { status: 502 }
      );
    }

    return Response.json(data, {
      status: response.status,
      headers: {
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    console.error(
      "[Perry] Backend request failed:",
      error instanceof Error ? error.message : "Unknown error"
    );

    return Response.json(
      { error: "Perry intelligence service unavailable" },
      { status: 502 }
    );
  }
}