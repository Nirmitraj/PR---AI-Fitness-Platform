
"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  Loader2,
  TrendingUp,
} from "lucide-react";

import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import {
  fromKg,
  formatWeight,
  type WeightUnit,
} from "@/lib/weight";
import type {
  PortfolioRange,
} from "@/lib/portfolio-range";

type ChartMode = "daily" | "cumulative";

type Point = {
  date: string;
  daily_volume_kg: number;
  cumulative_volume_kg: number;
};

type ChartResponse = {
  range: PortfolioRange;
  start_date: string;
  end_date: string;
  total_volume_kg: number;
  previous_total_kg: number | null;
  percent_change: number | null;
  points: Point[];
};

type DisplayPoint = Point & {
  value: number;
};

const LIME = "#B8F45A";

function displayDate(value: string) {
  return new Date(`${value}T00:00:00Z`).toLocaleDateString(
    "en-US",
    {
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    }
  );
}

function displayLongDate(value: string) {
  return new Date(`${value}T00:00:00Z`).toLocaleDateString(
    "en-US",
    {
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC",
    }
  );
}

function compactNumber(value: number) {
  return new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value);
}

type TooltipPayloadItem = {
  payload?: DisplayPoint;
};

function ChartTooltip({
  active,
  payload,
  unit,
  mode,
}: {
  active?: boolean;
  payload?: readonly TooltipPayloadItem[];
  unit: WeightUnit;
  mode: ChartMode;
}) {
  if (!active || !payload?.[0]?.payload) return null;

  const point = payload[0].payload;

  return (
    <div className="rounded-xl border border-white/10 bg-[#1B241E] px-4 py-3 shadow-xl">
      <p className="mb-1 text-xs text-gray-400">
        {displayLongDate(point.date)}
      </p>

     <p className="text-base font-semibold text-white">
  {formatWeight(
    mode === "daily"
      ? point.daily_volume_kg
      : point.cumulative_volume_kg,
    unit
  )}
</p>

      <p className="mt-1 text-xs text-lime-400">
        Daily: {formatWeight(point.daily_volume_kg, unit)}
      </p>
    </div>
  );
}

export default function PortfolioHeroChart({
  unit,
  range,
}: {
  unit: WeightUnit;
  range: PortfolioRange;
}) {
  const [mode, setMode] = useState<ChartMode>("cumulative");

  const [data, setData] = useState<ChartResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // The main number follows the user's cursor.
  const [hoveredPoint, setHoveredPoint] = useState<Point | null>(
    null
  );

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      setLoading(true);
      setError("");
      setHoveredPoint(null);
      setData(null);

      try {
        const response = await fetch(
          `/api/analytics/portfolio-chart?range=${range}`,
          {
            cache: "no-store",
            signal: controller.signal,
          }
        );

        const result = await response.json();

        if (!response.ok) {
          throw new Error(
            typeof result.detail === "string"
              ? result.detail
              : result.error || "Unable to load chart"
          );
        }

        if (!controller.signal.aborted) {
          setData(result as ChartResponse);
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load chart"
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
  }, [range]);

  const points = useMemo<DisplayPoint[]>(
    () =>
      (data?.points ?? []).map((point) => ({
        ...point,
        value: fromKg(
          mode === "cumulative"
            ? point.cumulative_volume_kg
            : point.daily_volume_kg,
          unit
        ),
      })),
    [data, mode, unit]
  );

  const visibleValue = hoveredPoint
    ? mode === "cumulative"
      ? hoveredPoint.cumulative_volume_kg
      : hoveredPoint.daily_volume_kg
    : mode === "cumulative"
      ? data?.total_volume_kg ?? 0
      : data?.points.at(-1)?.daily_volume_kg ?? 0;

  const percent = data?.percent_change;
  const hasComparison =
    percent !== null && percent !== undefined;
  const positive = hasComparison && percent >= 0;

  const hasTraining =
    (data?.total_volume_kg ?? 0) > 0;

  return (
    <section className="flex h-full min-h-0 flex-col overflow-hidden rounded-3xl border border-white/10 bg-[#111713] px-5 py-6 sm:px-8 sm:py-8">
      <div className="flex flex-wrap items-start justify-between gap-5">
        <div>
          <p className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-gray-400">
            {mode === "cumulative"
              ? "Total Training Volume"
              : "Daily Training Volume"}
          </p>

          <p
            className="text-4xl font-semibold tracking-tight text-white sm:text-5xl"
            aria-live="off"
          >
            {loading && !data
              ? "—"
              : formatWeight(visibleValue, unit)}
          </p>

          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
            {hoveredPoint ? (
              <span className="text-gray-400">
                {displayLongDate(hoveredPoint.date)}
              </span>
            ) : hasComparison ? (
              <>
                {positive ? (
                  <ArrowUpRight
                    size={17}
                    className="text-lime-400"
                  />
                ) : (
                  <ArrowDownRight
                    size={17}
                    className="text-orange-400"
                  />
                )}

                <span
                  className={
                    positive
                      ? "font-medium text-lime-400"
                      : "font-medium text-orange-400"
                  }
                >
                  {positive ? "+" : ""}
                  {percent!.toFixed(1)}%
                </span>

                <span className="text-gray-400">
                  vs. previous period
                </span>
              </>
            ) : (
              <span className="text-gray-400">
                {range === "all"
                  ? "All recorded training"
                  : "No previous-period baseline"}
              </span>
            )}
          </div>
        </div>

        <div className="flex rounded-xl border border-white/10 bg-[#1B241E] p-1">
          {(["cumulative", "daily"] as const).map(
            (value) => (
              <button
                key={value}
                type="button"
                onClick={() => {
                  setMode(value);
                  setHoveredPoint(null);
                }}
                aria-pressed={mode === value}
                className={`rounded-lg px-3 py-2 text-xs font-medium capitalize transition sm:px-4 ${
                  mode === value
                    ? "bg-[#32402E] text-lime-300"
                    : "text-gray-400 hover:text-white"
                }`}
              >
                {value}
              </button>
            )
          )}
        </div>
      </div>

      <div className="relative mt-6 min-h-0 w-full flex-1">
        {loading && (
          <div
            role="status"
            className="absolute inset-0 z-10 flex items-center justify-center gap-2 bg-[#111713]/75 text-sm text-gray-400"
          >
            <Loader2 size={18} className="animate-spin" />
            Loading performance...
          </div>
        )}

        {error && !loading ? (
          <div
            role="alert"
            className="flex h-full items-center justify-center text-sm text-red-400"
          >
            {error}
          </div>
        ) : !hasTraining && !loading ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 text-gray-400">
            <TrendingUp size={28} />
            <p className="text-sm">
              Your chart will grow as you log workouts.
            </p>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={points}
              margin={{
                top: 12,
                right: 4,
                bottom: 0,
                left: -18,
              }}

onMouseMove={(state) => {
  const index = state?.activeTooltipIndex;

  if (index === undefined || index === null) {
    setHoveredPoint(null);
    return;
  }

  const position = Number(index);

  if (
    !Number.isInteger(position) ||
    position < 0 ||
    position >= points.length
  ) {
    setHoveredPoint(null);
    return;
  }

  setHoveredPoint(points[position]);
}}

              onMouseLeave={() => setHoveredPoint(null)}
            >
              <defs>
                <linearGradient
                  id="prHeroGradient"
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <stop
                    offset="0%"
                    stopColor={LIME}
                    stopOpacity={0.2}
                  />

                  <stop
                    offset="100%"
                    stopColor={LIME}
                    stopOpacity={0}
                  />
                </linearGradient>
              </defs>

              <CartesianGrid
                vertical={false}
                stroke="#263329"
                strokeDasharray="3 5"
              />

              <XAxis
                dataKey="date"
                tickFormatter={displayDate}
                axisLine={false}
                tickLine={false}
                minTickGap={32}
                tick={{
                  fill: "#758579",
                  fontSize: 11,
                }}
              />

              <YAxis
                axisLine={false}
                tickLine={false}
                tickFormatter={compactNumber}
                width={54}
                tick={{
                  fill: "#758579",
                  fontSize: 11,
                }}
                domain={[0, "auto"]}
              />

              <Tooltip
                cursor={{
                  stroke: "#B8F45A",
                  strokeWidth: 1,
                  strokeDasharray: "4 4",
                }}
                content={(props) => (
<ChartTooltip
  active={props.active}
  payload={
    props.payload as
      | readonly TooltipPayloadItem[]
      | undefined
  }
  unit={unit}
  mode={mode}
/>
                )}
              />

              <Area
                type={
                  mode === "cumulative"
                    ? "monotone"
                    : "linear"
                }
                dataKey="value"
                stroke={LIME}
                strokeWidth={2.5}
                fill="url(#prHeroGradient)"
                dot={false}
                activeDot={{
                  r: 5,
                  fill: LIME,
                  stroke: "#111713",
                  strokeWidth: 3,
                }}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>
<div className="mt-5 border-t border-white/10 pt-4">
  <p className="text-xs text-gray-500">
    {data
      ? `${displayLongDate(data.start_date)} – ${displayLongDate(data.end_date)}`
      : ""}
  </p>
</div>
    </section>
  );
}
