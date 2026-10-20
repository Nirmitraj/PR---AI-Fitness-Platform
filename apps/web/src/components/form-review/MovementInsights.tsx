"use client";
import { useMemo, useState } from "react";
import type { Rep, Sample } from "@/lib/squat-analysis";
import { analyzeMovement, analyzeRepetitions, type MovementFrame } from "@/lib/movement-analysis";
import { createTechniqueObservations } from "@/lib/technique-observations";
import PerryFormCoaching from "@/components/form-review/PerryFormCoaching";

type Metric = "knee" | "hip" | "torso";
const metrics: { key: Metric; label: string }[] = [
  { key: "knee", label: "Knee angle" },
  { key: "hip", label: "Hip angle" },
  { key: "torso", label: "Torso inclination" },
];
function fmt(n: number | null, digits = 0) { return n == null ? "—" : `${n.toFixed(digits)}°`; }
function Chart({ frames, metric, onSeek }: { frames: MovementFrame[]; metric: Metric; onSeek: (time: number) => void }) {
  const width = 800, height = 230, left = 40, top = 16, right = 12, bottom = 34;
  const valid = frames.filter(f => f[metric] !== null && f.quality >= 0.65);
  if (valid.length < 3) return <p className="p-6 text-sm text-zinc-400">Not enough clearly tracked landmarks to graph this measurement.</p>;
  const last = Math.max(valid[valid.length - 1].time, 1);
  const values = valid.map(f => f[metric] as number);
  const min = Math.max(0, Math.floor((Math.min(...values) - 8) / 10) * 10);
  const max = Math.min(180, Math.max(min + 20, Math.ceil((Math.max(...values) + 8) / 10) * 10));
  const x = (t: number) => left + t / last * (width - left - right);
  const y = (v: number) => top + (max - v) / (max - min) * (height - top - bottom);
  // Break the line when a frame has missing/low-confidence landmarks.
  const paths: string[] = []; let current = "";
  for (const f of frames) {
    const v = f[metric];
    if (v == null || f.quality < 0.65) { if (current) paths.push(current); current = ""; continue; }
    current += `${current ? " L" : "M"}${x(f.time).toFixed(2)},${y(v).toFixed(2)}`;
  }
  if (current) paths.push(current);
  return <div className="overflow-x-auto"><svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${metric} angle over time; click the graph to seek the video`} className="w-full">
    {[0, 1, 2, 3, 4].map(i => { const v = min + (max - min) * i / 4; return <g key={i}><line x1={left} y1={y(v)} x2={width - right} y2={y(v)} stroke="#3f3f46" strokeDasharray="3 5"/><text x={left - 8} y={y(v) + 4} textAnchor="end" fontSize="11" fill="#a1a1aa">{Math.round(v)}°</text></g>; })}
    {[0, 1, 2, 3, 4].map(i => { const t = last * i / 4; return <text key={i} x={x(t)} y={height - 8} textAnchor="middle" fontSize="11" fill="#a1a1aa">{t.toFixed(1)}s</text>; })}
    {paths.map((d, i) => <path key={i} d={d} stroke="#a3e635" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" fill="none"/>)}
    <rect x={left} y={top} width={width - left - right} height={height - top - bottom} fill="transparent" className="cursor-crosshair" role="button" tabIndex={0} aria-label="Jump video to a time on the graph" onKeyDown={e => { if(e.key === "Enter" || e.key === " "){e.preventDefault();onSeek(last/2);} }} onClick={e => { const bounds = e.currentTarget.getBoundingClientRect(); const portion = (e.clientX - bounds.left) / bounds.width; onSeek(Math.max(0, Math.min(last, portion * last))); }} />
  </svg></div>;
}
export default function MovementInsights({ samples, reps, onSeek }: { samples: Sample[]; reps: Rep[]; onSeek: (time: number) => void }) {
  const [metric, setMetric] = useState<Metric>("knee");
  const frames = useMemo(() => analyzeMovement(samples), [samples]);
  const report = useMemo(() => analyzeRepetitions(reps, frames), [reps, frames]);
  const observations = useMemo(() => createTechniqueObservations(report, frames), [report, frames]);
  if (!samples.length) return null;
  return <section className="space-y-5 rounded-2xl border border-zinc-800 bg-zinc-950 p-4 sm:p-5">
    <div><h2 className="text-xl font-semibold text-white">Movement analysis</h2><p className="mt-1 text-sm text-zinc-400">Click anywhere on the graph to jump the video to that timestamp.</p></div>
    <div className="flex flex-wrap gap-2">{metrics.map(m => <button key={m.key} onClick={() => setMetric(m.key)} className={`rounded-lg border px-3 py-2 text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-lime-400 ${metric === m.key ? "border-lime-400 bg-lime-400 text-zinc-950" : "border-lime-500/35 bg-lime-400/5 text-lime-200 hover:border-lime-400 hover:bg-lime-400/15"}`}>{m.label}</button>)}</div>
    <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-2"><Chart frames={frames} metric={metric} onSeek={onSeek}/><p className="px-2 pb-1 text-xs text-lime-300">↗ Click the chart to inspect that moment in the video</p></div>
    <PerryFormCoaching reps={report} observations={observations}/>
    {report.length ? <div className="space-y-3"><h3 className="font-medium">Rep-by-rep phases & keyframes</h3>{report.map(r => <div key={r.rep} className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><strong>Rep {r.rep}</strong><span className={`text-xs ${r.reliable ? "text-lime-300" : "text-amber-300"}`}>{r.reliable ? "Good tracking" : "Low confidence — interpret cautiously"} · {Math.round(r.quality * 100)}% usable frames</span></div>
      <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4"><div><p className="text-xs text-zinc-400">Descent*</p>{r.descentSeconds.toFixed(2)}s</div><div><p className="text-xs text-zinc-400">Ascent</p>{r.ascentSeconds.toFixed(2)}s</div><div><p className="text-xs text-zinc-400">Knee at bottom</p>{fmt(r.kneeAtBottom)}</div><div><p className="text-xs text-zinc-400">Torso at bottom</p>{fmt(r.torsoAtBottom)}</div></div>
      <p className="mt-3 text-xs text-zinc-400">Hip angle at bottom: {fmt(r.hipAtBottom)} · Start-to-finish torso difference: {fmt(r.torsoChangeDegrees)}. No technique grade is inferred.</p>
      <div className="mt-3 flex flex-wrap gap-2">{([{ label: "Start", time: r.start }, { label: "Bottom", time: r.bottom }, { label: "Finish", time: r.end }] as const).map(k => <button key={k.label} onClick={() => onSeek(k.time)} className="rounded-lg border border-lime-500/40 bg-lime-400/10 px-3 py-2 text-xs font-semibold text-lime-200 transition hover:border-lime-400 hover:bg-lime-400/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-lime-400">{k.label} · {k.time.toFixed(1)}s</button>)}</div>
    </div>)}</div> : <p className="text-sm text-zinc-400">No complete cycles detected, so rep-phase comparisons are unavailable.</p>}
    {report.length > 0 && <section className="space-y-3 rounded-xl border border-zinc-700 bg-zinc-900/60 p-4" aria-label="Technique observations">
      <div><h3 className="text-lg font-semibold">Technique observations</h3><p className="mt-1 text-sm text-zinc-400">Evidence-based comparisons from the uploaded clip. Select an observation to inspect its video timestamp.</p></div>
      <div className="grid gap-3 md:grid-cols-2">{observations.map(note => <article key={note.id} className="rounded-xl border border-zinc-700 bg-zinc-950 p-4">
        <div className="mb-2 flex items-center justify-between gap-2"><span className="text-xs uppercase tracking-wide text-lime-300">{note.kind === "tracking" ? "Tracking quality" : note.kind === "comparison" ? "Rep comparison" : "Movement pattern"}</span><span className="text-xs text-zinc-400">Rep {note.rep}</span></div>
        <h4 className="font-medium">{note.title}</h4><p className="mt-2 text-sm leading-6 text-zinc-300">{note.detail}</p>
        <p className="mt-2 text-xs text-zinc-400">Evidence: {note.evidence}</p>
        {note.caution && <p className="mt-2 text-xs text-amber-300">Limit: {note.caution}</p>}
        <button type="button" onClick={() => onSeek(note.time)} className="mt-3 rounded-lg border border-lime-500/60 bg-lime-400/10 px-3 py-2 text-xs font-semibold text-lime-200 transition hover:border-lime-400 hover:bg-lime-400/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-lime-400">Inspect at {note.time.toFixed(1)}s →</button>
      </article>)}</div>
    </section>}
    <p className="text-xs leading-5 text-zinc-500">*The underlying detector starts a rep only after the knees pass its movement threshold, so “descent” is a partial measured phase, not necessarily the full descent. Single-camera 2D landmarks cannot establish true 3D squat depth, spinal loading, bracing, or injury risk. Missing/low-confidence frames break the plotted line.</p>
  </section>;
}
