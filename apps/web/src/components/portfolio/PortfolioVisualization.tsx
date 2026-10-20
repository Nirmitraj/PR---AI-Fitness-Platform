
"use client";

import dynamic from "next/dynamic";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import PortfolioHeroChart from "@/components/PortfolioHeroChart";
import WorkoutHeatmap from "@/components/portfolio/WorkoutHeatmap";
import type { PortfolioRange } from "@/lib/portfolio-range";
import type { WeightUnit } from "@/lib/weight";

const MuscleBody3D = dynamic(
  () => import("@/components/portfolio/MuscleBody3D"),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[420px] items-center justify-center text-sm text-gray-400">
        Loading 3D muscle visualization...
      </div>
    ),
  }
);

export type Visualization =
  | "volume"
  | "frequency"
  | "activity"
  | "muscles";


type DashboardData = {
  period_days: number;

  summary: {
    total_workouts: number;
    total_sets: number;
    active_days: number;
    total_volume_kg: number;
  };

  // ADD THIS
  volume: {
    date: string;
    volume: number;
  }[];

  frequency: {
    week: string;
    workouts: number;
  }[];

  activity: {
    date: string;
    count: number;
  }[];

  muscles: {
    muscle: string;
    sets: number;
  }[];
};


type Props = {
  view: Visualization;
  range: PortfolioRange;
  unit: WeightUnit;
  data: DashboardData;
};

function formatWeek(value: string) {
  const [year, month, day] = value.split("-").map(Number);

  return new Date(
    Date.UTC(year, month - 1, day)
  ).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

function FrequencyChart({
  data,
}: {
  data: DashboardData;
}) {
  const weeks = data.frequency;
  const total = data.summary.total_workouts;

  return (
    <section className="pr-hero flex h-full min-h-0 flex-col overflow-hidden p-5 sm:p-8">
      <div className="mb-8">
        <p className="text-xs font-semibold uppercase tracking-widest text-[#96A39A]">
          Workout Frequency
        </p>

        <p className="mt-3 text-4xl font-semibold tracking-tight text-white">
          {total.toLocaleString()}
        </p>

        <p className="mt-2 text-sm text-gray-400">
          Workouts recorded in the selected period
        </p>
      </div>

      {weeks.length === 0 || total === 0 ? (
        <div className="flex h-72 items-center justify-center text-sm text-gray-400">
          No workouts during this period
        </div>
      ) : (
        <div className="min-h-0 w-full flex-1">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={weeks}
              margin={{
                top: 8,
                right: 8,
                left: -20,
                bottom: 0,
              }}
              accessibilityLayer
            >
              <CartesianGrid
                vertical={false}
                stroke="rgba(255,255,255,0.055)"
              />

              <XAxis
                dataKey="week"
                tickFormatter={formatWeek}
                axisLine={false}
                tickLine={false}
                minTickGap={25}
                tick={{ fontSize: 11, fill: "#96A39A" }}
              />

              <YAxis
                allowDecimals={false}
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 11, fill: "#96A39A" }}
              />

              <Tooltip
                contentStyle={{
                  backgroundColor: "#1C2620",
                  border: "1px solid #344539",
                  borderRadius: 12,
                  color: "#FFFFFF",
                }}
                labelFormatter={(label) =>
                  `Week of ${formatWeek(String(label))}`
                }
              />

              <Bar
                dataKey="workouts"
                name="Workouts"
                fill="#B8F45A"
                maxBarSize={38}
                radius={[5, 5, 0, 0]}
                isAnimationActive={false}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}

export default function PortfolioVisualization({
  view,
  range,
  unit,
  data,
}: Props) {
  return (
    <div className="h-[520px] w-full min-w-0 sm:h-[560px]">
      
      {/* 1. Training Volume */}
      {view === "volume" && (
        <PortfolioHeroChart
          unit={unit}
          range={range}
        />
      )}

      {/* 2. Workout Frequency */}
      {view === "frequency" && (
        <FrequencyChart data={data} />
      )}

      {/* 3. Workout Activity Heatmap */}
      {view === "activity" && (
        <WorkoutHeatmap
          activity={data.activity}
          volume={data.volume}
          periodDays={data.period_days}
          unit={unit}
        />
      )}

      {/* 4. 3D Muscle Distribution */}
      {view === "muscles" && (
        <section className="pr-hero flex h-full min-h-0 flex-col overflow-hidden p-5 sm:p-8">
          <div className="mb-4 shrink-0">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#96A39A]">
              Muscle Distribution
            </p>

            <h2 className="mt-2 text-2xl font-semibold text-white">
              Your Training Anatomy
            </h2>

            <p className="mt-1 text-sm text-gray-400">
              Rotate the model to explore muscle activity.
            </p>
          </div>

          <div className="min-h-0 flex-1">
            <MuscleBody3D muscles={data.muscles} />
          </div>
        </section>
      )}
    </div>
  );
}

