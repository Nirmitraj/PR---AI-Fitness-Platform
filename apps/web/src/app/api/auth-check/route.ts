
import { auth } from "@clerk/nextjs/server";

const API_BASE =
  process.env.FASTAPI_INTERNAL_URL ??
  "http://127.0.0.1:8000";

async function forward(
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

    const data = await response.json();

    return Response.json(data, {
      status: response.status,
    });
  } catch {
    return Response.json(
      { error: "Workout service unavailable" },
      { status: 502 }
    );
  }
}

export async function GET() {
  return forward("GET");
}

export async function POST(request: Request) {
  return forward("POST", request);
}
