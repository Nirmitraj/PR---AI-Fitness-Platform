
import { auth } from "@clerk/nextjs/server";

const API_BASE =
  process.env.FASTAPI_INTERNAL_URL ??
  "http://127.0.0.1:8000";

async function forwardToFastAPI(
  method: "GET" | "POST",
  request?: Request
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
      { error: "Session token unavailable" },
      { status: 401 }
    );
  }

  try {
    const response = await fetch(
      `${API_BASE}/api/v1/workouts`,
      {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          ...(method === "POST"
            ? { "Content-Type": "application/json" }
            : {}),
        },
        body:
          method === "POST" && request
            ? await request.text()
            : undefined,
        cache: "no-store",
      }
    );

    const raw = await response.text();

    let data: unknown;

    try {
      data = JSON.parse(raw);
    } catch {
      console.error(
        "Unexpected FastAPI response:",
        response.status,
        raw.slice(0, 300)
      );

      return Response.json(
        { error: "Unexpected backend response" },
        { status: 502 }
      );
    }

    return Response.json(data, {
      status: response.status,
    });
  } catch (error) {
    console.error("Workout API proxy error:", error);

    return Response.json(
      { error: "Unable to reach FastAPI" },
      { status: 502 }
    );
  }
}

export async function GET() {
  return forwardToFastAPI("GET");
}

export async function POST(request: Request) {
  return forwardToFastAPI("POST", request);
}
