
import { auth } from "@clerk/nextjs/server";

const API_BASE =
  process.env.FASTAPI_INTERNAL_URL ??
  "http://127.0.0.1:8000";

async function forward(
  method: "GET" | "PATCH",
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
      { error: "Session unavailable" },
      { status: 401 }
    );
  }

  let body: string | undefined;

  if (method === "PATCH") {
    let payload: unknown;

    try {
      payload = await request?.json();
    } catch {
      return Response.json(
        { error: "Invalid JSON" },
        { status: 400 }
      );
    }

    if (
      !payload ||
      typeof payload !== "object" ||
      !("weight_unit" in payload) ||
      !["kg", "lbs"].includes(
        String(payload.weight_unit)
      )
    ) {
      return Response.json(
        { error: "Invalid weight unit" },
        { status: 400 }
      );
    }

    body = JSON.stringify({
      weight_unit: payload.weight_unit,
    });
  }

  try {
    const response = await fetch(
      `${API_BASE}/api/v1/users/me/preferences`,
      {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          ...(method === "PATCH"
            ? { "Content-Type": "application/json" }
            : {}),
        },
        body,
        cache: "no-store",
      }
    );

    const data = await response.json();

    return Response.json(data, {
      status: response.status,
      headers: {
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    return Response.json(
      { error: "Preferences service unavailable" },
      { status: 502 }
    );
  }
}

export async function GET() {
  return forward("GET");
}

export async function PATCH(request: Request) {
  return forward("PATCH", request);
}
