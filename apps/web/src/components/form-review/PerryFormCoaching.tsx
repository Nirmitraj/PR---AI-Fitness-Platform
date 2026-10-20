"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { RepMovement } from "@/lib/movement-analysis";
import type { TechniqueObservation } from "@/lib/technique-observations";

type Turn = { role: "user" | "assistant"; text: string };
type ApiResult = { message?: string; conversation_id?: string; detail?: string; error?: string };

function evidenceMessage(reps: RepMovement[], notes: TechniqueObservation[]): string {
  const rows = reps.slice(0, 8).map(r =>
    `Rep ${r.rep}: bottom ${r.bottom.toFixed(1)}s, knee ${r.kneeAtBottom === null ? "unknown" : r.kneeAtBottom.toFixed(0) + " deg"}, hip ${r.hipAtBottom === null ? "unknown" : r.hipAtBottom.toFixed(0) + " deg"}, torso ${r.torsoAtBottom === null ? "unknown" : r.torsoAtBottom.toFixed(0) + " deg"}, descent ${r.descentSeconds.toFixed(2)}s, ascent ${r.ascentSeconds.toFixed(2)}s, usable frames ${Math.round(r.quality * 100)}%, ${r.reliable ? "reliable" : "low confidence"}`
  );
  const observations = notes.slice(0, 5).map(n => `${n.title} (rep ${n.rep}, ${n.time.toFixed(1)}s): ${n.evidence}`);
  const preamble = `Please review my BARBELL SQUAT using ONLY the measured evidence below. This is browser-based single-camera 2D MediaPipe tracking, NOT a video you can see. Explain what was measured, note uncertainty, and offer at most 2 cautious, practical form cues consistent with the squat exercise catalog. Do not claim to have watched the clip or diagnose injury. Cite rep numbers/timestamps. If evidence is insufficient, say so.\n`;
  const body = `Reps detected: ${reps.length}.\n${rows.join("\n")}\nObservations:\n${observations.join("\n") || "No notable comparisons"}`;
  return (preamble + body).slice(0, 1480);
}

export default function PerryFormCoaching({ reps, observations }: { reps: RepMovement[]; observations: TechniqueObservation[] }) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const controller = useRef<AbortController | null>(null);
  const generation = useRef(0);
  // New analysis must never accidentally keep an older video's context.
  useEffect(() => {
    const current = ++generation.current;
    const pending = controller.current;
    queueMicrotask(() => {
      if (current !== generation.current) return;
      pending?.abort();
      controller.current = null;
      setConversationId(null);
      setTurns([]);
      setQuestion("");
      setError("");
      setBusy(false);
    });
    return () => { generation.current++; pending?.abort(); };
  }, [reps, observations]);

  async function ask(text: string, initial = false) {
    if ((!initial && !text.trim()) || busy) return;
    const snapshot = generation.current;
    const prompt = initial ? evidenceMessage(reps, observations) : text.trim();
    const ctl = new AbortController();
    controller.current = ctl;
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/perry/chat", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: prompt, persist: true, conversation_id: initial ? null : conversationId }),
        signal: ctl.signal,
      });
      const data = await response.json() as ApiResult;
      if (!response.ok) throw new Error(data.detail || data.error || `Perry returned ${response.status}`);
      if (!data.message || !data.conversation_id) throw new Error("Perry returned an incomplete response.");
      if (ctl.signal.aborted || snapshot !== generation.current) return;
      setConversationId(data.conversation_id);
      setTurns(old => [...old, { role: "user", text: initial ? "Review my squat form using the measured observations." : text }, { role: "assistant", text: data.message! }]);
      setQuestion("");
    } catch (e) {
      if (!ctl.signal.aborted && snapshot === generation.current) setError(e instanceof Error ? e.message : "Perry is unavailable");
    } finally {
      if (controller.current === ctl && snapshot === generation.current) { controller.current = null; setBusy(false); }
    }
  }

  if (reps.length === 0) return null;
  return <section className="mt-5 rounded-xl border border-lime-500/25 bg-zinc-900/60 p-4" aria-label="Perry AI form coaching">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h3 className="text-lg font-semibold text-white">Ask Perry about these reps</h3>
        <p className="mt-1 text-sm text-zinc-400">Perry receives measured angles, timing, tracking quality, and observations—not your original video.</p></div>
      {!conversationId && <button type="button" disabled={busy} onClick={() => void ask("", true)} className="rounded-lg bg-lime-400 px-4 py-2 text-sm font-semibold text-black disabled:opacity-50">{busy ? "Perry is reviewing…" : "Get Perry's form review"}</button>}
    </div>
    {turns.length > 0 && <div role="log" className="mt-4 max-h-96 space-y-3 overflow-y-auto rounded-xl border border-zinc-700 bg-zinc-950 p-3">
      {turns.map((turn, i) => <div key={i} className={turn.role === "user" ? "ml-8 rounded-lg bg-zinc-800 p-3 text-sm" : "mr-4 whitespace-pre-wrap rounded-lg border border-lime-500/20 p-3 text-sm leading-6 text-zinc-200"}>{turn.text}</div>)}
    </div>}
    {conversationId && <form className="mt-3 flex gap-2" onSubmit={e => { e.preventDefault(); void ask(question); }}>
      <input aria-label="Ask Perry a follow-up about this review" value={question} onChange={e => setQuestion(e.target.value)} maxLength={1500} disabled={busy} placeholder="Why was rep 2 different?" className="min-w-0 flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white outline-none focus:border-lime-400"/>
      <button type="submit" disabled={busy || !question.trim()} className="rounded-lg bg-lime-400 px-4 py-2 text-sm font-semibold text-black disabled:opacity-50">Send</button>
    </form>}
    {error && <p role="alert" className="mt-3 text-sm text-red-300">{error}</p>}
    {conversationId && <p className="mt-3 text-xs text-zinc-400">Saved to your Perry conversation history. <Link href="/portfolio" className="text-lime-300 underline">Open Perry in Portfolio</Link> to continue later.</p>}
    <p className="mt-3 text-xs text-amber-200/80">Single-camera estimates may be inaccurate. Perry's feedback is for technique education, not injury diagnosis or a guarantee of safe lifting.</p>
  </section>;
}
