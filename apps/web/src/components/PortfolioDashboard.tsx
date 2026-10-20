"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  CalendarDays, ChartNoAxesCombined, Dumbbell, History,
  PersonStanding, Plus, RefreshCw, X, Video,
} from "lucide-react";
import { useWeightUnit } from "@/hooks/useWeightUnit";
import WeightUnitSelector from "@/components/WeightUnitSelector";
import PortfolioRangeSelector from "@/components/portfolio/PortfolioRangeSelector";
import PortfolioVisualization, { type Visualization } from "@/components/portfolio/PortfolioVisualization";
import ExerciseWatchlists from "@/components/portfolio/ExerciseWatchlists";
import ExerciseFocusPanel from "@/components/portfolio/ExerciseFocusPanel";
import PerryPortfolioChat from "@/components/perry/PerryPortfolioChat";
import type { PortfolioRange } from "@/lib/portfolio-range";

type Dashboard = {
  period_days: number;
  summary: { total_workouts: number; total_volume_kg: number; total_sets: number; active_days: number };
  volume: { date: string; volume: number }[];
  frequency: { week: string; workouts: number }[];
  muscles: { muscle: string; sets: number }[];
  activity: { date: string; count: number }[];
  exercise_options: { id: string; name: string }[];
  progression: Record<string, { date: string; weight: number }[]>;
};

const OVERALL_VIEWS: { value: Visualization; label: string; icon: typeof ChartNoAxesCombined }[] = [
  { value: "volume", label: "Volume", icon: ChartNoAxesCombined },
  { value: "frequency", label: "Workout Frequency", icon: Dumbbell },
  { value: "activity", label: "Activity", icon: CalendarDays },
  { value: "muscles", label: "Muscle Distribution", icon: PersonStanding },
];

export default function PortfolioDashboard() {
  const [range, setRange] = useState<PortfolioRange>("30");
  const [view, setView] = useState<Visualization>("volume");
  const [selectedExerciseId, setSelectedExerciseId] = useState<string | null>(null);
  const [data, setData] = useState<Dashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const { unit, loading: unitLoading, saving: unitSaving, error: unitError, updateUnit } = useWeightUnit();

useEffect(() => {
  const controller = new AbortController();

  async function loadDashboard() {
    // Avoid synchronous state updates inside the effect.
    await Promise.resolve();

    if (controller.signal.aborted) return;

    setLoading(true);
    setError("");
    setData(null);

    try {
      const response = await fetch(
        `/api/analytics/dashboard?days=${range}`,
        {
          cache: "no-store",
          signal: controller.signal,
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.detail ||
          result.error ||
          "Unable to load analytics"
        );
      }

      if (!controller.signal.aborted) {
        setData(result as Dashboard);
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        setError(
          err instanceof Error
            ? err.message
            : "Analytics unavailable"
        );
      }
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
      }
    }
  }

  void loadDashboard();

  return () => controller.abort();
}, [range]);

  function toggleExercise(exerciseId: string) {
    setSelectedExerciseId((previous) => previous === exerciseId ? null : exerciseId);
  }

  return (
    <main className="pr-portfolio min-h-screen px-5 py-8 sm:px-8 lg:px-12 xl:px-16 2xl:px-20">
      <div className="mx-auto max-w-[1900px] space-y-7">
        <header className="flex flex-wrap items-center justify-between gap-5">
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-[#B8F45A]">PR / Fitness Portfolio</p>
            <h1 className="text-3xl font-semibold tracking-tight text-white sm:text-4xl">Your Performance</h1>
            <p className="mt-2 text-sm text-[#96A39A]">Every set. Every rep. Every improvement.</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link href="/training-plans" className="inline-flex items-center gap-2 rounded-xl border border-[#B8F45A]/30 bg-[#182419] px-4 py-3 text-sm font-medium text-[#B8F45A] transition-colors hover:bg-[#243426]"><CalendarDays size={17} aria-hidden="true" /> Planner</Link>
            <Link href="/form-review" className="inline-flex items-center gap-2 rounded-xl border border-[#B8F45A]/30 bg-[#182419] px-4 py-3 text-sm font-medium text-[#B8F45A] transition-colors hover:bg-[#243426] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B8F45A]"><Video size={17} aria-hidden="true" /> AI Form Review</Link>
            <Link href="/history" className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-[#151B18] px-4 py-3 text-sm font-medium text-white hover:bg-[#202923]">
              <History size={17} /> Workout History
            </Link>
            <Link href="/workouts/new" className="pr-button-primary"><Plus size={18} />Start Workout</Link>
          </div>
        </header>

        <div className="grid items-start gap-5 lg:grid-cols-[270px_minmax(0,1fr)] xl:grid-cols-[300px_minmax(0,1fr)_300px]">
          <ExerciseWatchlists unit={unit} selectedId={selectedExerciseId} onSelect={toggleExercise} />

          <div className="min-w-0 space-y-4">
            <div className="overflow-x-auto pb-1">
              <div className="flex w-max min-w-full flex-nowrap items-center gap-4">
                <div className="shrink-0"><PortfolioRangeSelector value={range} onChange={setRange} /></div>
                {!selectedExerciseId && (
                  <div role="group" aria-label="Overall portfolio chart" className="flex shrink-0 flex-nowrap items-center gap-1.5">
                    {OVERALL_VIEWS.map(({ value, label, icon: Icon }) => (
                      <button key={value} type="button" aria-pressed={view === value} onClick={() => setView(value)}
                        className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 py-2.5 text-xs font-medium transition-colors xl:text-sm ${view === value ? "border-[#B8F45A] bg-[#B8F45A] text-[#0B0F0E]" : "border-white/10 bg-[#151B18] text-[#96A39A] hover:bg-[#202923] hover:text-white"}`}>
                        <Icon size={15} />{label}
                      </button>
                    ))}
                  </div>
                )}
                {selectedExerciseId && (
                  <button type="button" onClick={() => setSelectedExerciseId(null)}
                    className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-[#B8F45A]/30 px-3 py-2.5 text-xs font-medium text-[#B8F45A] hover:bg-[#202923]">
                    <X size={15} /> Back to Overall
                  </button>
                )}
                <div className="ml-auto shrink-0"><WeightUnitSelector value={unit} disabled={unitLoading || unitSaving || !!unitError}
                  onChange={(next) => { void updateUnit(next); }}/></div>
              </div>
            </div>

            {unitError && <p role="alert" className="text-sm text-red-400">{unitError}. Refresh to retry preferences.</p>}
            {(loading && !selectedExerciseId) && (
              <div role="status" className="pr-hero flex h-[520px] items-center justify-center gap-3 text-[#96A39A] sm:h-[560px]">
                <RefreshCw size={18} className="animate-spin" /> Loading your fitness portfolio...
              </div>
            )}
            {!selectedExerciseId && !loading && error && <p role="alert" className="rounded-xl border border-red-500/20 p-5 text-red-400">{error}</p>}
            {unitLoading || unitError ? (
              <div className="pr-hero flex h-64 items-center justify-center text-sm text-[#96A39A]">{unitError ? "Weight preference unavailable" : "Loading preferences..."}</div>
            ) : selectedExerciseId ? (
              <ExerciseFocusPanel exerciseId={selectedExerciseId} range={range} unit={unit} />
            ) : !loading && data && !error ? (
              <PortfolioVisualization view={view} range={range} unit={unit} data={data} />
            ) : null}
          </div>
          <PerryPortfolioChat />
        </div>
      </div>
    </main>
  );
}
