
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Dumbbell,
  TrendingUp,
  Trophy,
  CalendarDays,
  Loader2,
} from "lucide-react";

import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
} from "recharts";
import { useWeightUnit } from "@/hooks/useWeightUnit";
import {
  fromKg,
  formatWeight,
} from "@/lib/weight";

type ExerciseAnalytics = {
  exercise: {
    id: string;
    name: string;
    muscle_group: string | null;
  };
  summary: {
    total_sessions: number;
    total_sets: number;
    total_reps: number;
    total_volume_kg: number;
    heaviest_weight_kg: number;
    best_set_volume_kg: number;
    best_estimated_1rm_kg: number;
  };
  strength_progression: {
    date: string;
    weight_kg: number;
  }[];
  volume_progression: {
    month: string;
    volume_kg: number;
  }[];
  recent_sessions: {
    workout_id: string;
    workout_name: string;
    performed_at: string;
    volume_kg: number;
    sets: {
      set_number: number;
      weight_kg: number;
      reps: number;
      volume_kg: number;
    }[];
  }[];
};

const LIME = "#B8F45A";
const GRID = "#29352C";
const MUTED = "#9CA3AF";

const tooltipStyle = {
  backgroundColor: "#18231D",
  border: "1px solid #344539",
  borderRadius: 12,
  color: "#FFFFFF",
};


function formatDate(value: string) {
  const date = new Date(value);

  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatChartDate(value: string) {
  return new Date(`${value}T00:00:00Z`)
    .toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    });
}

function Metric({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: string;
  icon: typeof Dumbbell;
}) {
  return (
    <div className="rounded-2xl border border-white/10 bg-[#151B18] p-5">
      <div className="mb-4 flex items-center justify-between">
        <p className="text-sm text-gray-400">{label}</p>
        <Icon size={19} className="text-lime-400" />
      </div>

      <p className="text-2xl font-bold">{value}</p>
    </div>
  );
}

function Panel({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section className="min-w-0 rounded-2xl border border-white/10 bg-[#151B18] p-5">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="mt-1 mb-6 text-xs text-gray-400">
        {description}
      </p>
      {children}
    </section>
  );
}

export default function ExerciseAnalyticsDashboard({
  exerciseId,
}: {
  exerciseId: string;
}) {
  const [data, setData] = useState<ExerciseAnalytics | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const {
  unit,
  loading: unitLoading,
  error: unitError,
} = useWeightUnit();


  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      await Promise.resolve();
      if (controller.signal.aborted) return;
      setLoading(true);
      setError("");
      setData(null);

      try {
        const response = await fetch(
          `/api/analytics/exercises/${exerciseId}`,
          {
            cache: "no-store",
            signal: controller.signal,
          }
        );

        const result = await response.json();

        if (!response.ok) {
          throw new Error(
            result.detail ??
              result.error ??
              "Unable to load exercise analytics"
          );
        }

        if (!controller.signal.aborted) {
          setData(result);
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load exercise analytics"
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    load();

    return () => controller.abort();
  }, [exerciseId]);
  

  if (loading || unitLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center gap-3 bg-[#0B0F0E] text-gray-300">
        <Loader2 className="animate-spin" />
        Loading exercise analytics...
      </main>
    );
  }

  if (error || unitError || !data) {
    return (
      <main className="min-h-screen bg-[#0B0F0E] px-6 py-12 text-white">
        <div className="mx-auto max-w-4xl">
          <Link
            href="/history"
            className="text-lime-400"
          >
            ← Back to Workout History
          </Link>

          <p role="alert" className="mt-8 text-red-400">
            {error || unitError || "No exercise data found"}
          </p>
        </div>
      </main>
    );
  }

  const { exercise, summary } = data;

const strengthData = data.strength_progression.map(
  (point) => ({
    ...point,
    weight_kg: fromKg(point.weight_kg, unit),
  })
);

const volumeData = data.volume_progression.map(
  (point) => ({
    ...point,
    volume_kg: fromKg(point.volume_kg, unit),
  })
);


  return (
    <main className="min-h-screen bg-[#0B0F0E] text-white">
      <div className="mx-auto max-w-7xl px-5 py-10">
        <Link
          href="/history"
          className="mb-7 inline-flex items-center gap-2 text-sm text-gray-400 hover:text-white"
        >
          <ArrowLeft size={18} />
          Back to Workout History
        </Link>

        <div className="mb-9">
          <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-lime-400">
            PR / Exercise Portfolio
          </p>

          <h1 className="text-3xl font-bold">
            {exercise.name}
          </h1>

          <p className="mt-2 capitalize text-gray-400">
            {exercise.muscle_group || "Other"} · Performance Analytics
          </p>
        </div>

        <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Metric
            label="Heaviest Set"
            value={`${formatWeight(summary.heaviest_weight_kg, unit)}`}
            icon={Trophy}
          />

          <Metric
            label="Total Training Volume"
            value={`${formatWeight(summary.total_volume_kg, unit)}`}
            icon={TrendingUp}
          />

          <Metric
            label="Sessions"
            value={String(summary.total_sessions)}
            icon={CalendarDays}
          />

          <Metric
            label="Total Sets"
            value={String(summary.total_sets)}
            icon={Dumbbell}
          />
        </div>

        <div className="mb-6 grid gap-4 sm:grid-cols-2">
          <Metric
            label="Best Set Volume"
            value = {`${formatWeight(summary.best_set_volume_kg, unit)}`}
            icon={TrendingUp}
          />

          <Metric
            label="Estimated 1RM"
            value={`${formatWeight(summary.best_estimated_1rm_kg, unit)}`}
            icon={Trophy}
          />
        </div>

        <div className="mb-6">
          <Panel
            title="Strength Progression"
            description="Highest recorded set weight per UTC training day"
          >
            <div className="h-80 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={strengthData}>
                  <CartesianGrid
                    stroke={GRID}
                    vertical={false}
                  />

                  <XAxis
                    dataKey="date"
                    tickFormatter={formatChartDate}
                    stroke={MUTED}
                    minTickGap={25}
                    tick={{ fontSize: 11 }}
                  />

                  <YAxis
                    stroke={MUTED}
                    width={55}
                    tick={{ fontSize: 11 }}
                  />

                  <Tooltip
                    contentStyle={tooltipStyle}
                    labelFormatter={(label) =>
                      formatChartDate(String(label))
                    }
                  />

                  <Line
                    type="monotone"
                    dataKey="weight_kg"
                    name={`Heaviest weight (${unit})`}
                    stroke={LIME}
                    strokeWidth={3}
                    dot={{ r: 4 }}
                    activeDot={{ r: 6 }}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Panel>
        </div>

        <div className="mb-6">
          <Panel
            title="Training Volume Progression"
            description="Total weight × reps per calendar month"
          >
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={volumeData}>
                  <CartesianGrid
                    stroke={GRID}
                    vertical={false}
                  />

                  <XAxis
                    dataKey="month"
                    stroke={MUTED}
                    tick={{ fontSize: 11 }}
                  />

                  <YAxis
                    stroke={MUTED}
                    tick={{ fontSize: 11 }}
                  />

                  <Tooltip contentStyle={tooltipStyle} />

                  <Bar
                    dataKey="volume_kg"
                    name={`Training volume (${unit})`}
                    fill={LIME}
                    radius={[6, 6, 0, 0]}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Panel>
        </div>

        <Panel
          title="Recent Training Sessions"
          description="Your latest sets recorded for this exercise"
        >
          <div className="space-y-4">
            {data.recent_sessions.map((session) => (
              <div
                key={session.workout_id}
                className="rounded-xl border border-white/10 bg-[#0B0F0E] p-4"
              >
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-semibold">
                      {session.workout_name}
                    </h3>
                    <p className="mt-1 text-xs text-gray-400">
                      {formatDate(session.performed_at)}
                    </p>
                  </div>

                  <p className="text-sm text-lime-400">
                    {formatWeight(session.volume_kg, unit)} volume
                  </p>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="text-left text-gray-400">
                      <tr>
                        <th className="pb-3">Set</th>
                        <th className="pb-3">Weight</th>
                        <th className="pb-3">Reps</th>
                        <th className="pb-3">Volume</th>
                      </tr>
                    </thead>

                    <tbody>
                      {session.sets.map((set, index) => (
                        <tr
                          key={index}
                          className="border-t border-white/10"
                        >
                          <td className="py-3">
                            {set.set_number}
                          </td>
                          <td>
                            {formatWeight(set.weight_kg, unit)}
                          </td>
                          <td>{set.reps}</td>
                          <td>
                            {formatWeight(set.volume_kg, unit)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </main>
  );
}
