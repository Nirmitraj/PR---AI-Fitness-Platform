
import { Suspense } from "react";

type AnalyticsOverview = {
  total_workouts: number;
  available_exercises: number;
  total_volume_kg: number;
  personal_records: number;
};

async function getAnalytics(): Promise<AnalyticsOverview> {
  const response = await fetch(
    "http://127.0.0.1:8000/api/v1/analytics/overview",
    { cache: "no-store" }
  );

  if (!response.ok) {
    throw new Error(
      `FastAPI returned HTTP ${response.status}`
    );
  }

  return response.json();
}

async function AnalyticsCards() {
  let data: AnalyticsOverview;

  try {
    data = await getAnalytics();
  } catch (error) {
    console.error("Analytics API error:", error);

    return (
      <div className="mt-8 rounded-xl border border-red-500/30 bg-red-500/10 p-6">
        <h2 className="font-semibold text-red-400">
          Backend connection unavailable
        </h2>
        <p className="mt-2 text-sm text-gray-300">
          Please check that FastAPI is running
          on port 8000.
        </p>
      </div>
    );
  }

  const metrics = [
    {
      label: "Total Workouts",
      value: data.total_workouts,
    },
    {
      label: "Available Exercises",
      value: data.available_exercises,
    },
    {
      label: "Training Volume (kg)",
      value: data.total_volume_kg,
    },
    {
      label: "Personal Records",
      value: data.personal_records,
    },
  ];

  return (
    <div className="mt-10 grid gap-4 md:grid-cols-4">
      {metrics.map((metric) => (
        <div
          key={metric.label}
          className="rounded-xl border border-white/10 bg-[#151B18] p-6"
        >
          <p className="text-sm text-gray-400">
            {metric.label}
          </p>

          <p className="mt-3 text-3xl font-bold">
            {metric.value.toLocaleString()}
          </p>
        </div>
      ))}
    </div>
  );
}

export default function AnalyticsPage() {
  return (
    <main className="min-h-screen bg-[#0B0F0E] p-8 text-white">
      <div className="mx-auto max-w-6xl">
        <h1 className="text-4xl font-bold">
          PR Analytics
        </h1>

        <p className="mt-2 text-gray-400">
          Your fitness portfolio
        </p>

        <Suspense
          fallback={
            <p className="mt-10 text-gray-400">
              Loading your fitness analytics...
            </p>
          }
        >
          <AnalyticsCards />
        </Suspense>
      </div>
    </main>
  );
}
