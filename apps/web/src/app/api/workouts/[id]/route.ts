
import { auth } from "@clerk/nextjs/server";

const API_BASE =
  process.env.FASTAPI_INTERNAL_URL ??
  "http://127.0.0.1:8000";

type Context = {
  params: Promise<{ id: string }>;
};

async function forward(
  method: "PUT" | "DELETE",
  request: Request,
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

  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      id
    )
  ) {
    return Response.json(
      { error: "Invalid workout ID" },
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
      `${API_BASE}/api/v1/workouts/${id}`,
      {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          ...(method === "PUT"
            ? { "Content-Type": "application/json" }
            : {}),
        },
        body:
          method === "PUT"
            ? await request.text()
            : undefined,
        cache: "no-store",
      }
    );

    if (response.status === 204) {
      return new Response(null, {
        status: 204,
        headers: {
          "Cache-Control": "private, no-store",
        },
      });
    }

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

export async function PUT(
  request: Request,
  context: Context
) {
  return forward("PUT", request, context);
}

export async function DELETE(
  request: Request,
  context: Context
) {
  return forward("DELETE", request, context);
}
