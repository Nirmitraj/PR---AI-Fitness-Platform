"use client";
import { useEffect, useMemo, useState } from "react";
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Line, LineChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { formatWeight, fromKg, type WeightUnit } from "@/lib/weight";
import type { PortfolioRange } from "@/lib/portfolio-range";

type ExerciseTab = "volume" | "frequency" | "weight";
type Point = {
  date: string;
  daily_volume_kg: number;
  cumulative_volume_kg: number;
  highest_weight_kg: number | null;
};
type Result = {
  exercise: { id: string; name: string };
  summary: { period_volume_kg: number; period_sets: number; weight_pr_kg: number; estimated_1rm_kg: number };
  top_sets: { date: string; weight_kg: number; reps: number; set_volume_kg: number }[];
  points: Point[];
  frequency: { week: string; workouts: number }[];
};
const LIME = "#B8F45A";
const tooltipStyle = { backgroundColor: "#1C2620", border: "1px solid rgba(255,255,255,0.12)", borderRadius: 12, color: "white" };
function shortDate(input: string) {
  return new Date(`${input}T00:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric" });
}
function Stat({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return <div className="pr-card min-w-0 p-5"><p className="text-xs uppercase tracking-widest text-[#96A39A]">{label}</p>
    <p className="mt-3 break-words text-2xl font-semibold text-white">{value}</p>
    {detail && <p className="mt-2 text-xs text-[#96A39A]">{detail}</p>}
  </div>;
}
export default function ExerciseFocusPanel({ exerciseId, range, unit }: {
  exerciseId: string; range: PortfolioRange; unit: WeightUnit;
}) {
  const [tab, setTab] = useState<ExerciseTab>("volume");
  const [data, setData] = useState<Result | null>(null);
  const [loadedRequest, setLoadedRequest] = useState<string | null>(null);
  const requestKey = `${exerciseId}:${range}`;
  const loading = loadedRequest !== requestKey;
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    (async () => {
      try {
        const response = await fetch(`/api/analytics/exercise-portfolio/${exerciseId}?range=${range}`, {
          cache: "no-store", signal: controller.signal,
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.detail || result.error || "Failed to load exercise");
        if (!controller.signal.aborted) {
          setData(result);
          setError("");
        }
      } catch (err) {
        if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Unable to load exercise");
      } finally { if (!controller.signal.aborted) setLoadedRequest(requestKey); }
    })();
    return () => controller.abort();
  }, [exerciseId, range, requestKey]);
  const points = useMemo(() => (data?.points ?? []).map(p => ({
    ...p,
    volume: fromKg(p.cumulative_volume_kg, unit),
    weight: p.highest_weight_kg == null ? null : fromKg(p.highest_weight_kg, unit),
  })), [data, unit]);
  const total = data?.summary.period_volume_kg ?? 0;
  return <div className="space-y-5">
    <section className="pr-hero flex h-[520px] min-h-0 flex-col p-5 sm:h-[560px] sm:p-8">
      <header className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-[#96A39A]">Exercise Portfolio</p>
          <h2 className="mt-2 text-2xl font-semibold text-white">{data?.exercise.name ?? "Your Exercise"}</h2>
          <p className="mt-2 text-sm text-[#B8F45A]">{loading ? "Loading..." :
            tab === "volume" ? formatWeight(total, unit) :
            tab === "frequency" ? `${new Set(data?.frequency.flatMap((w) => w.week) ?? []).size} active weeks` :
            formatWeight(data?.summary.weight_pr_kg ?? 0, unit)}</p>
        </div>
        <div role="group" aria-label="Exercise chart" className="flex flex-wrap gap-1 rounded-xl border border-white/10 bg-[#1C2620] p-1">
          {([{ id: "volume", name: "Volume" }, { id: "frequency", name: "Frequency" }, { id: "weight", name: "Weight Progression" }] as const).map(t =>
            <button key={t.id} type="button" aria-pressed={tab === t.id} onClick={() => setTab(t.id)}
              className={`rounded-lg px-3 py-2 text-xs font-medium ${tab === t.id ? "bg-[#B8F45A] text-black" : "text-[#96A39A] hover:text-white"}`}>{t.name}</button>
          )}
        </div>
      </header>
      {!loading && error ? <p role="alert" className="text-sm text-red-400">{error}</p> : loading ?
        <div role="status" className="flex flex-1 items-center justify-center text-sm text-[#96A39A]">Loading exercise performance...</div> :
        <div className="min-h-0 flex-1">
          {tab === "volume" && (
            <ResponsiveContainer width="100%" height="100%"><AreaChart data={points} accessibilityLayer>
              <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.055)"/>
              <XAxis dataKey="date" tickFormatter={shortDate} minTickGap={32} axisLine={false} tickLine={false} tick={{ fill: "#96A39A", fontSize: 11 }}/>
              <YAxis width={55} axisLine={false} tickLine={false} tick={{ fill: "#96A39A", fontSize: 11 }}/>
              <Tooltip contentStyle={tooltipStyle} labelFormatter={v => shortDate(String(v))} formatter={(v) => [`${Number(v).toLocaleString(undefined, { maximumFractionDigits: 1 })} ${unit}`, "Cumulative volume"]}/>
              <Area type="monotone" dataKey="volume" name="Cumulative volume" stroke={LIME} strokeWidth={2.5} fill={LIME} fillOpacity={0.09} dot={false} isAnimationActive={false}/>
            </AreaChart></ResponsiveContainer>
          )}
          {tab === "frequency" && (
            <ResponsiveContainer width="100%" height="100%"><BarChart data={data?.frequency ?? []} accessibilityLayer>
              <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.055)"/>
              <XAxis dataKey="week" tickFormatter={shortDate} minTickGap={20} axisLine={false} tickLine={false} tick={{ fill: "#96A39A", fontSize: 11 }}/>
              <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: "#96A39A", fontSize: 11 }}/>
              <Tooltip contentStyle={tooltipStyle} labelFormatter={v => `Week of ${shortDate(String(v))}`}/>
              <Bar dataKey="workouts" name="Sessions with exercise" fill={LIME} maxBarSize={36} radius={[6, 6, 0, 0]} isAnimationActive={false}/>
            </BarChart></ResponsiveContainer>
          )}
          {tab === "weight" && (
            <ResponsiveContainer width="100%" height="100%"><LineChart data={points.filter(p => p.weight !== null)} accessibilityLayer>
              <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.055)"/>
              <XAxis dataKey="date" tickFormatter={shortDate} minTickGap={32} axisLine={false} tickLine={false} tick={{ fill: "#96A39A", fontSize: 11 }}/>
              <YAxis width={55} axisLine={false} tickLine={false} tick={{ fill: "#96A39A", fontSize: 11 }}/>
              <Tooltip contentStyle={tooltipStyle} labelFormatter={v => shortDate(String(v))} formatter={v => [`${Number(v).toLocaleString(undefined, {maximumFractionDigits:1})} ${unit}`, "Heaviest set"]}/>
              <Line type="monotone" dataKey="weight" name="Heaviest set" stroke={LIME} strokeWidth={2.5} dot={{r:3}} activeDot={{r:5}} isAnimationActive={false}/>
            </LineChart></ResponsiveContainer>
          )}
        </div>
      }
    </section>
    {!loading && !error && data && <div className="grid gap-4 md:grid-cols-3">
      <Stat label="Weight Personal Record" value={formatWeight(data.summary.weight_pr_kg, unit)} detail="Heaviest logged set · all time" />
      <div className="pr-card min-w-0 p-5">
        <p className="text-xs uppercase tracking-widest text-[#96A39A]">Top 3 Heaviest Sets</p>
        <div className="mt-3 space-y-2">{data.top_sets.map((s,i) => <div key={`${i}-${s.date}`} className="flex justify-between gap-2 text-sm">
          <span className="text-gray-400">#{i+1} · {s.reps} reps</span><span className="font-semibold text-white">{formatWeight(s.weight_kg,unit)}</span>
        </div>)}{data.top_sets.length === 0 && <p className="text-sm text-gray-400">No sets yet</p>}</div>
      </div>
      <Stat label="Estimated 1RM" value={formatWeight(data.summary.estimated_1rm_kg,unit)} detail="Epley estimate from sets of 1–10 reps · all time" />
    </div>}
  </div>;
}
