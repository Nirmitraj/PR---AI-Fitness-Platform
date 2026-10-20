import { perryBackendGet } from "@/lib/server/perry-backend";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);

  const rawLimit = searchParams.get("limit") ?? "5";

  if (!/^\d+$/.test(rawLimit)) {
    return Response.json(
      { error: "Limit must be an integer" },
      { status: 400 }
    );
  }

  const limit = Number(rawLimit);

  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 20) {
    return Response.json(
      { error: "Limit must be between 1 and 20" },
      { status: 400 }
    );
  }

  return perryBackendGet(
    `recent-workouts?limit=${limit}`
  );
}