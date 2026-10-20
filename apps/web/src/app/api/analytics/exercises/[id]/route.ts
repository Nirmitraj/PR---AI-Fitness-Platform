
import { auth } from "@clerk/nextjs/server";

const API_BASE =
  process.env.FASTAPI_INTERNAL_URL ??
  "http://127.0.0.1:8000";

type Context = {
  params: Promise<{ id: string }>;
};

export async function GET(
  _request: Request,
  context: Context
) {
  const { userId, getToken } = await auth();

  if (!userId) {
    return Response.json(
      { error: "Authentication required" },
      { status: 401 }
    );
  }

  const { id } = await context.params;

  const uuidPattern =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  if (!uuidPattern.test(id)) {
    return Response.json(
      { error: "Invalid exercise ID" },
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
    const response = await fetch(
      `${API_BASE}/api/v1/analytics/exercises/${id}`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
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
      { error: "Exercise analytics unavailable" },
      { status: 502 }
    );
  }
}
