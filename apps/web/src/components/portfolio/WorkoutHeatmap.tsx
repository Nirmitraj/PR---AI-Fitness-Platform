
"use client";

import { useMemo } from "react";
import { CalendarDays } from "lucide-react";
import {
  formatWeight,
  type WeightUnit,
} from "@/lib/weight";

type ActivityDay = {
  date: string;
  count: number;
};

type VolumeDay = {
  date: string;
  volume: number;
};

type HeatmapDay = {
  date: string;
  count: number;
  volume_kg: number;
};

type Props = {
  activity: ActivityDay[];
  volume: VolumeDay[];
  periodDays: number;
  unit: WeightUnit;
};

const COLORS = [
  "#29352D", // Zero volume
  "#416B3C", // Low volume
  "#6FA83F", // Moderate volume
  "#91CC49", // High volume
  "#B8F45A", // Highest volume
];

const CELL_SIZE = 17;
const CELL_GAP = 4;

const WEEKDAYS = [
  "Mon", "", "Wed", "", "Fri", "", "Sun",
];

function parseUtcDate(value: string) {
  return new Date(`${value}T00:00:00Z`);
}

function dateKey(date: Date) {
  return date.toISOString().slice(0, 10);
}

function formatDate(value: string) {
  return parseUtcDate(value).toLocaleDateString(
    "en-US",
    {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC",
    }
  );
}

function getIntensity(
  volume: number,
  maxVolume: number
) {
  if (volume <= 0 || maxVolume <= 0) {
    return 0;
  }

  const ratio = volume / maxVolume;

  if (ratio <= 0.25) return 1;
  if (ratio <= 0.5) return 2;
  if (ratio <= 0.75) return 3;

  return 4;
}

export default function WorkoutHeatmap({
  activity,
  volume,
  periodDays,
  unit,
}: Props) {
  const {
    weeks,
    totalWorkouts,
    totalVolume,
    activeDays,
    maxVolume,
  } = useMemo(() => {
    const volumeMap = new Map(
      volume.map((day) => [
        day.date,
        Number(day.volume) || 0,
      ])
    );

    const activityMap = new Map(
      activity.map((day) => [
        day.date,
        Number(day.count) || 0,
      ])
    );

    const dates = Array.from(
      new Set([
        ...activity.map((day) => day.date),
        ...volume.map((day) => day.date),
      ])
    ).sort();

    if (dates.length === 0) {
      return {
        weeks: [] as (HeatmapDay | null)[][],
        totalWorkouts: 0,
        totalVolume: 0,
        activeDays: 0,
        maxVolume: 0,
      };
    }

    const firstDate = parseUtcDate(dates[0]);
    const lastDate = parseUtcDate(
      dates[dates.length - 1]
    );

    const mondayOffset =
      (firstDate.getUTCDay() + 6) % 7;

    const gridStart = new Date(firstDate);

    gridStart.setUTCDate(
      gridStart.getUTCDate() - mondayOffset
    );

    const weeks: (HeatmapDay | null)[][] = [];

    const cursor = new Date(gridStart);

    let totalWorkouts = 0;
    let totalVolume = 0;
    let activeDays = 0;
    let maxVolume = 0;

    while (cursor <= lastDate) {
      const week: (HeatmapDay | null)[] = [];

      for (let day = 0; day < 7; day++) {
        const key = dateKey(cursor);

        if (
          cursor < firstDate ||
          cursor > lastDate
        ) {
          week.push(null);
        } else {
          const count = activityMap.get(key) ?? 0;

          const volumeKg =
            volumeMap.get(key) ?? 0;

          week.push({
            date: key,
            count,
            volume_kg: volumeKg,
          });

          totalWorkouts += count;
          totalVolume += volumeKg;

          if (count > 0) {
            activeDays++;
          }

          maxVolume = Math.max(
            maxVolume,
            volumeKg
          );
        }

        cursor.setUTCDate(
          cursor.getUTCDate() + 1
        );
      }

      weeks.push(week);
    }

    return {
      weeks,
      totalWorkouts,
      totalVolume,
      activeDays,
      maxVolume,
    };
  }, [activity, volume]);

  return (
    <section
      id="workout-heatmap"
      aria-labelledby="workout-heatmap-title"
      className="pr-hero flex h-full min-h-0 flex-col overflow-hidden p-5 sm:p-8"
    >
      {/* Header */}
      <div className="mb-5 flex shrink-0 flex-wrap items-start justify-between gap-3">
        <div>
          <h2
            id="workout-heatmap-title"
            className="pr-section-title"
          >
            Workout Activity
          </h2>

          <p className="pr-section-description mt-1">
            Training volume across{" "}
            {periodDays.toLocaleString()} days
          </p>
        </div>

        <CalendarDays
          size={20}
          className="text-[#B8F45A]"
          aria-hidden="true"
        />
      </div>

      {/* Summary */}
      <div className="mb-5 flex shrink-0 flex-wrap gap-x-7 gap-y-3">
        <div>
          <p className="text-xs text-[#96A39A]">
            Total volume
          </p>

          <p className="mt-1 text-xl font-semibold text-white">
            {formatWeight(totalVolume, unit)}
          </p>
        </div>

        <div>
          <p className="text-xs text-[#96A39A]">
            Active days
          </p>

          <p className="mt-1 text-xl font-semibold text-white">
            {activeDays}
          </p>
        </div>

        <div>
          <p className="text-xs text-[#96A39A]">
            Workouts
          </p>

          <p className="mt-1 text-xl font-semibold text-white">
            {totalWorkouts}
          </p>
        </div>
      </div>

      {weeks.length === 0 ? (
        <div className="flex flex-1 items-center justify-center text-sm text-gray-400">
          No workout activity available.
        </div>
      ) : (
        <>
          {/* Bigger GitHub-style calendar */}
          <div className="flex min-h-0 flex-1 items-center overflow-x-auto overflow-y-hidden pb-3">
            <div className="flex w-max gap-3">
              {/* Weekday labels */}
              <div
                className="grid shrink-0 grid-rows-7"
                style={{ rowGap: CELL_GAP }}
              >
                {WEEKDAYS.map((label, index) => (
                  <div
                    key={index}
                    className="flex items-center text-[10px] text-[#96A39A]"
                    style={{
                      height: CELL_SIZE,
                      width: 28,
                    }}
                  >
                    {label}
                  </div>
                ))}
              </div>

              {/* Week columns */}
              <div
                className="flex"
                style={{
                  columnGap: CELL_GAP,
                }}
              >
                {weeks.map((week, weekIndex) => (
                  <div
                    key={weekIndex}
                    className="grid grid-rows-7"
                    style={{
                      rowGap: CELL_GAP,
                    }}
                  >
                    {week.map((day, dayIndex) => {
                      if (!day) {
                        return (
                          <span
                            key={`empty-${dayIndex}`}
                            aria-hidden="true"
                            style={{
                              width: CELL_SIZE,
                              height: CELL_SIZE,
                            }}
                          />
                        );
                      }

                      const intensity = getIntensity(
                        day.volume_kg,
                        maxVolume
                      );

                      const tooltip =
                        `${formatDate(day.date)}\n` +
                        `Workouts: ${day.count}\n` +
                        `Volume: ${formatWeight(
                          day.volume_kg,
                          unit
                        )}`;

                      return (
                        <div
                          key={day.date}
                          title={tooltip}
                          aria-label={tooltip.replaceAll(
                            "\n",
                            ", "
                          )}
                          role="img"
                          className="shrink-0 rounded-[3px] transition-colors duration-150"
                          style={{
                            width: CELL_SIZE,
                            height: CELL_SIZE,
                            backgroundColor:
                              COLORS[intensity],
                          }}
                        />
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Legend */}
          <div className="mt-4 flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
            <p className="text-xs text-[#68776D]">
              Each square represents one UTC day.
              Color indicates logged training volume.
            </p>

            <div className="flex items-center gap-2">
              <span className="text-[11px] text-[#96A39A]">
                Less
              </span>

              {COLORS.map((color) => (
                <span
                  key={color}
                  className="rounded-[3px]"
                  style={{
                    width: 15,
                    height: 15,
                    backgroundColor: color,
                  }}
                />
              ))}

              <span className="text-[11px] text-[#96A39A]">
                More
              </span>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
