import { perryBackendGet } from "@/lib/server/perry-backend";

type RouteContext = {
  params: Promise<{
    exerciseId: string;
  }>;
};

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(
  request: Request,
  context: RouteContext
) {
  const { exerciseId } = await context.params;

  if (!UUID_PATTERN.test(exerciseId)) {
    return Response.json(
      { error: "Invalid exercise ID" },
      { status: 400 }
    );
  }

  const { searchParams } = new URL(request.url);

  const rawDays = searchParams.get("days") ?? "90";

  if (!/^\d+$/.test(rawDays)) {
    return Response.json(
      { error: "Days must be an integer" },
      { status: 400 }
    );
  }

  const days = Number(rawDays);

  if (!Number.isSafeInteger(days) || days < 1 || days > 365) {
    return Response.json(
      { error: "Days must be between 1 and 365" },
      { status: 400 }
    );
  }

  return perryBackendGet(
    `exercise-progress/${exerciseId}?days=${days}`
  );
}