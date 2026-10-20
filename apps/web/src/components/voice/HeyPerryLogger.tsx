"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, Loader2, Volume2 } from "lucide-react";
import { fromKg, toKg, roundForInput, type WeightUnit } from "@/lib/weight";

type Exercise = { id: string; name: string };
type Draft = { exercise: Exercise | null; weight: number | null; reps: number | null; unit: WeightUnit | null };
type Interpretation = { action: "update" | "confirm" | "cancel" | "finish" | "repeat" | "stop"; exercise: string | null; weight: number | null; reps: number | null; unit: WeightUnit | null };
type Status = "off" | "starting" | "listening" | "resting" | "thinking" | "speaking";
const EMPTY: Draft = { exercise: null, weight: null, reps: null, unit: null };
const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const TOKENS = new Set(["the", "a", "an", "some", "for", "with", "my", "on", "of", "exercise", "sets", "set", "reps", "rep", "weight", "do", "doing", "did", "i", "me", "like", "that", "thing", "one"]);
const ALIASES: Array<[RegExp, string]> = [
  [/\bbench\s*press\b/gi, "bench press"],
  [/\bbench(?:ing)?\b(?!\s+press)/gi, "bench press"],
  [/\bpush\s*ups?\b/gi, "push up"],
  [/\bpull\s*ups?\b/gi, "pull up"],
  [/\blat\s+pull\s*downs?\b/gi, "lat pulldown"],
  [/\bshoulder\s+press\b/gi, "overhead press"],
  [/\bchest\s+press\b/gi, "bench press"],
  [/\btriceps?\s+pushdowns?\b/gi, "triceps pushdown"],
  [/\bbicep\s+curls?\b/gi, "curl"],
];
function searchText(text: string) { return ALIASES.reduce((v, [re, to]) => v.replace(re, to), text.toLowerCase()); }
function stem(word: string) {
  const t = word.toLowerCase();
  // Lightweight inflection handling (squats -> squat, presses -> press, lunges -> lunge).
  if (t.endsWith("ies") && t.length > 4) return t.slice(0, -3) + "y";
  if (t.endsWith("ses") && t.length > 4) return t.slice(0, -2);
  if (t.endsWith("s") && !t.endsWith("ss") && t.length > 3) return t.slice(0, -1);
  return t;
}
function tokens(text: string) {
  return normalize(text).split(" ").map(stem).filter(w => w.length > 1 && !TOKENS.has(w));
}
const EQUIPMENT = new Set(["barbell", "dumbbell", "machine", "cable", "smith", "kettlebell", "bodyweight"]);
const MODIFIERS = new Set(["incline", "decline", "flat", "close", "wide", "seated", "standing", "front", "back"]);
const MOVEMENT = new Set(["squat", "deadlift", "lunge", "press", "row", "curl", "pulldown", "pullup", "pushup", "extension", "raise", "fly", "crunch", "dip", "plank", "thrust", "clean", "snatch"]);
function scoreCandidate(query: string, exercise: Exercise): number {
  const q = [...new Set(tokens(searchText(query)))];
  const e = [...new Set(tokens(exercise.name))];
  if (!q.length) return 0;
  const wantedMovements = q.filter(t => MOVEMENT.has(t));
  // A matching piece of equipment must never override the WRONG movement.
  if (wantedMovements.length && wantedMovements.some(t => !e.includes(t))) return -100;
  const matched = q.filter(t => e.includes(t));
  if (!matched.length) return 0;
  let score = matched.length / q.length * 12 + matched.length / Math.max(1, e.length) * 4;
  if (q.every(t => e.includes(t))) score += 8;
  if (normalize(exercise.name) === normalize(query)) score += 20;
  for (const word of q) {
    if (!e.includes(word) && EQUIPMENT.has(word)) score -= 9;
    if (!e.includes(word) && MODIFIERS.has(word)) score -= 7;
  }
  return score;
}
function isSafariBrowser() { return /^((?!chrome|chromium|crios|fxios|edgios|edg).)*safari/i.test(navigator.userAgent); }
const isExplicitExit = (value: string) => /^(?:hey perry[, ]*)?(?:stop listening|stop perry|goodbye perry|end conversation|end perry session)[.!? ]*$/i.test(value.trim());

export default function HeyPerryLogger({ unit, disabled = false, onConfirm, onFinishWorkout }: {
  unit: WeightUnit;
  disabled?: boolean;
  onConfirm: (set: { exercise: Exercise; weight: number; reps: number }) => void;
  onFinishWorkout?: () => void;
}) {
  const [status, setStatus] = useState<Status>("off");
  const [transcript, setTranscript] = useState("");
  const [assistantMessage, setAssistantMessage] = useState("Click Talk to Perry to start a hands-free conversation.");
  const [error, setError] = useState("");
  const [draftView, setDraftView] = useState<Draft>(EMPTY);
  const [confirmedCount, setConfirmedCount] = useState(0);

  const activeRef = useRef(false);
  const streamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const rafRef = useRef<number | null>(null);
  const draftRef = useRef<Draft>({ ...EMPTY });
  const pendingRef = useRef(false);
  const lastSetRef = useRef<Draft | null>(null);
  const busyRef = useRef(false);
  const passiveRef = useRef(false);
  const intelligenceConversationRef = useRef<string | null>(null);
  const choicesRef = useRef<Exercise[]>([]);
  const speechCancelRef = useRef<(() => void) | null>(null);
  const unitRef = useRef(unit);
  const onConfirmRef = useRef(onConfirm);
  const onFinishRef = useRef(onFinishWorkout);
  useEffect(() => { unitRef.current = unit; onConfirmRef.current = onConfirm; onFinishRef.current = onFinishWorkout; }, [unit, onConfirm, onFinishWorkout]);

  function clearAudio() {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
    recorderRef.current = null;
  }

  function stopSession() {
    activeRef.current = false;
    busyRef.current = false;
    speechCancelRef.current?.();
    speechCancelRef.current = null;
    window.speechSynthesis?.cancel();
    clearAudio();
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    void audioContextRef.current?.close();
    audioContextRef.current = null;
    setStatus("off");
  }
  useEffect(() => () => {
    activeRef.current = false;
    window.speechSynthesis?.cancel();
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
    streamRef.current?.getTracks().forEach((track) => track.stop());
    void audioContextRef.current?.close();
  }, []);

  async function say(message: string) {
    if (!activeRef.current) return;
    setAssistantMessage(message);
    setStatus("speaking");
    // Keep the recording off during synthesized speech to avoid logging Perry's own voice.
    // "Interrupt Perry" immediately stops playback and starts listening.
    clearAudio();
    await new Promise<void>((resolve) => {
      if (!window.speechSynthesis) { resolve(); return; }
      const u = new SpeechSynthesisUtterance(message);
      u.lang = "en-US"; u.rate = 1.03; u.pitch = 1;
      let settled = false;
      const done = () => { if (settled) return; settled = true; window.clearTimeout(watchdog); speechCancelRef.current = null; resolve(); };
      const watchdog = window.setTimeout(() => { window.speechSynthesis.cancel(); done(); }, 15000);
      speechCancelRef.current = () => { window.speechSynthesis.cancel(); done(); };
      u.onend = done;
      u.onerror = done;
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(u);
    });
  }

  async function listen() {
    if (!activeRef.current) return;
    try {
      const safari = isSafariBrowser();
      // Safari may mute an already-open capture stream when speechSynthesis plays.
      // Refresh the input after Perry finishes speaking; keep Chrome's existing stream.
      if (safari) {
        streamRef.current?.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        const freshStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: false,
            autoGainControl: true,
          },
        });
        if (!activeRef.current) {
          freshStream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = freshStream;
      }
      const stream = streamRef.current;
      if (!stream) throw new Error("Microphone is not available.");
      const mime = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"].find(
        (candidate) => MediaRecorder.isTypeSupported(candidate)
      );
      if (!mime) throw new Error("This browser cannot record supported audio.");

      // Safari commonly encodes MP4/AAC; don't label it as WebM.
      const recorder = new MediaRecorder(stream, { mimeType: mime });
      recorderRef.current = recorder;
      const chunks: BlobPart[] = [];
      const context = audioContextRef.current ?? new AudioContext();
      audioContextRef.current = context;
      if (context.state === "suspended") await context.resume();
      if (!activeRef.current) return;
      if (context.state !== "running") throw new Error("Microphone audio analyzer could not start.");

      const track = stream.getAudioTracks()[0];
      if (!track || track.readyState !== "live" || !track.enabled) {
        throw new Error("Microphone is unavailable or disconnected. Check browser microphone settings.");
      }
      console.log("[Perry] Microphone:", {
        browser: safari ? "Safari" : "Other",
        label: track.label,
        readyState: track.readyState,
        muted: track.muted,
        audioContext: context.state,
        format: recorder.mimeType,
      });

      const input = context.createMediaStreamSource(stream);
      const analyser = context.createAnalyser();
      analyser.fftSize = 2048;
      input.connect(analyser);
      const values = new Uint8Array(analyser.fftSize);
      let finished = false;
      let spoken = false;
      let began = 0;
      let lastVoice = 0;
      let backupTimer: ReturnType<typeof setTimeout> | null = null;

      const complete = () => {
        if (finished) return;
        finished = true;
        if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
        if (backupTimer !== null) clearTimeout(backupTimer);
        input.disconnect();
        // Stopping the recorder fires onstop after final dataavailable.
        if (recorder.state === "recording") recorder.stop();
      };

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.push(event.data);
      };
      recorder.onerror = () => {
        setError("Browser audio recording failed. Check the microphone and try again.");
        complete();
      };
      recorder.onstop = () => {
        if (backupTimer !== null) clearTimeout(backupTimer);
        input.disconnect();
        // Release Safari capture between turns before speech output begins.
        if (safari) {
          stream.getTracks().forEach((track) => track.stop());
          if (streamRef.current === stream) streamRef.current = null;
        }
        if (!activeRef.current) return;
        const blob = new Blob(chunks, { type: recorder.mimeType || mime });
        console.log("[Perry] Recording:", {
          size: blob.size,
          type: blob.type,
          speechDetected: spoken,
          durationMs: Math.round(performance.now() - began),
        });
        // Append an audio playback control only in explicitly enabled debug mode.
        // Visit /workouts/new?perryAudioDebug=1 to listen to Safari's captured audio.
        if (safari && new URLSearchParams(window.location.search).has("perryAudioDebug")) {
          const url = URL.createObjectURL(blob);
          const player = document.createElement("audio");
          player.controls = true;
          player.src = url;
          player.style.maxWidth = "100%";
          document.body.appendChild(player);
          window.setTimeout(() => {
            player.remove();
            URL.revokeObjectURL(url);
          }, 60_000);
        }
        // In resting mode no silent recording is sent to transcription; Perry waits quietly.
        if (passiveRef.current && !spoken) {
          if (activeRef.current) void listen();
          return;
        }
        if (blob.size < 1000) {
          if (activeRef.current) void listen();
          return;
        }
        // The transcription service, not RMS alone, determines whether there was speech.
        void processAudio(blob);
      };

      // Do not show Listening until MediaRecorder has actually started.
      recorder.start();
      began = performance.now();
      lastVoice = began;
      setStatus(passiveRef.current ? "resting" : "listening");

      // Safari's AudioContext/VAD can report silence while MP4 is still capturing.
      // Give Safari a full 7 seconds; keep Chrome's automatic silence detection.
      const maxDurationMs = safari ? 7000 : 15000;
      backupTimer = setTimeout(complete, maxDurationMs + 250);
      function frame() {
        if (!activeRef.current || finished) { complete(); return; }
        analyser.getByteTimeDomainData(values);
        let sum = 0;
        for (let i = 0; i < values.length; i++) {
          const x = (values[i] - 128) / 128;
          sum += x * x;
        }
        const rms = Math.sqrt(sum / values.length);
        const now = performance.now();
        if (rms > 0.008) {
          spoken = true;
          lastVoice = now;
        }
        const silenceEndedTurn = !safari && spoken && now - lastVoice > 2000 && now - began > 1000;
        if (silenceEndedTurn || now - began >= maxDurationMs) { complete(); return; }
        rafRef.current = requestAnimationFrame(frame);
      }
      rafRef.current = requestAnimationFrame(frame);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to listen");
      stopSession();
    }
  }

  async function processAudio(blob: Blob) {
    if (!activeRef.current || busyRef.current) return;
    busyRef.current = true;
    setStatus("thinking");
    setError("");
    try {
      const form = new FormData(); 
      const extension = blob.type.includes("mp4")
  ? "mp4"
  : "webm";

form.set("audio", blob, `perry.${extension}`);
      const response = await fetch("/api/perry/transcribe", { method: "POST", body: form });
      const result = await response.json() as { text?: string; error?: string };
      if (!response.ok) throw new Error(result.error || "Transcription failed");
      if (!activeRef.current) return;
const spoken = (result.text || "").trim();

console.log("[Perry] Transcribed text:", spoken);

setTranscript(spoken);
      if (!spoken || /^(you|thank you|thanks)[.!?]*$/i.test(spoken)) {
        if (!passiveRef.current) await say("I didn't catch that. Try again.");
        return;
      }
      passiveRef.current = false;
      await processSpeech(spoken);
    } catch (e) {
      const message = e instanceof Error ? e.message : "Voice service unavailable";
      setError(message);
      await say("Something went wrong. Please try again.");
    } finally {
      busyRef.current = false;
      if (activeRef.current) void listen();
    }
  }

  async function interpret(text: string): Promise<Interpretation> {
    const draft = draftRef.current;
    const response = await fetch("/api/perry/interpret", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, context: { exerciseName: draft.exercise?.name ?? null, weight: draft.weight, reps: draft.reps, unit: draft.unit, awaitingConfirmation: pendingRef.current } }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "AI interpretation failed");
    return data as Interpretation;
  }

  async function resolveExercise(query: string): Promise<{ exercise: Exercise | null; ambiguity: Exercise[] }> {
    // The database is the source of truth: NEVER fabricate exercise names or IDs.
    const expanded = searchText(query);
    const keywords = [...new Set(tokens(expanded))];
    const movements = keywords.filter(t => MOVEMENT.has(t));
    // Search the canonical singular movement FIRST; plural user phrases often fail catalog text search.
    const terms = [...new Set([...movements, expanded, query, ...keywords])].slice(0, 8);
    const results = await Promise.all(terms.map(async term => {
      const params = new URLSearchParams({ search: term, limit: "100" });
      const response = await fetch(`http://127.0.0.1:8000/api/v1/exercises?${params}`, { cache: "no-store" });
      if (!response.ok) throw new Error("Can't search your exercise library right now.");
      const data = await response.json() as { exercises?: Exercise[] };
      return data.exercises ?? [];
    }));
    const byId = new Map<string, Exercise>();
    for (const list of results) for (const exercise of list) byId.set(exercise.id, exercise);
    const ranked = [...byId.values()]
      .map(exercise => ({ exercise, score: scoreCandidate(expanded, exercise) }))
      .filter(x => x.score >= 5)
      .sort((a,b) => b.score - a.score);
    console.log("[Perry] Catalog matches:", ranked.slice(0, 8).map(x => ({ name: x.exercise.name, score: x.score })));
    if (!ranked.length) return { exercise: null, ambiguity: [] };
    // One obvious match can be proposed, but user must still CONFIRM the whole set.
    if (ranked.length === 1 || ranked[0].score - ranked[1].score >= 9) {
      return { exercise: ranked[0].exercise, ambiguity: [] };
    }
    return { exercise: null, ambiguity: ranked.slice(0, 3).map(x => x.exercise) };
  }

  function chooseCandidate(text: string): Exercise | null {
    const choices = choicesRef.current;
    if (!choices.length) return null;
    const value = normalize(text);
    const index = /\b(?:first|number 1|option 1|one)\b/.test(value) ? 0
      : /\b(?:second|number 2|option 2|two)\b/.test(value) ? 1
      : /\b(?:third|number 3|option 3|three)\b/.test(value) ? 2 : -1;
    if (index >= 0) return choices[index] ?? null;
    const ranks = choices.map(exercise => ({ exercise, score: scoreCandidate(value, exercise) })).sort((a,b)=>b.score-a.score);
    return ranks[0]?.score >= 3 && (ranks.length === 1 || ranks[0].score > ranks[1].score + 1) ? ranks[0].exercise : null;
  }

  function publish(next: Draft) { draftRef.current = next; setDraftView({ ...next }); }

  async function askPerryIntelligence(question: string) {
    const response = await fetch("/api/perry/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: question,
        conversation_id: intelligenceConversationRef.current,
        persist: true,
      }),
    });
    const result = await response.json() as {
      message?: string;
      conversation_id?: string;
      error?: string;
      detail?: string;
    };
    if (!response.ok) throw new Error(result.error || result.detail || "Perry couldn't answer right now.");
    if (!activeRef.current) return;
    if (result.conversation_id) intelligenceConversationRef.current = result.conversation_id;
    const answer = (result.message || "I couldn't find an answer in your training data.").trim();
    // Use the same grounded answer that appears in Perry's Portfolio chat.
    // speechSynthesis reads text, so strip visual Markdown syntax.
    const spokenAnswer = answer
      .replace(/\*\*/g, "")
      .replace(/[`#]/g, "")
      .replace(/\[[^\]]+\]\([^)]+\)/g, (value) => value.slice(1, value.indexOf("]")))
      .slice(0, 1200);
    passiveRef.current = true;
    await say(spokenAnswer);
  }

  async function classifyVoiceIntent(text: string): Promise<"question" | "workout"> {
    const response = await fetch("/api/perry/voice-intent", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    });
    if (!response.ok) throw new Error("Perry couldn't interpret your request.");
    const data = await response.json() as { intent?: string };
    return data.intent === "question" ? "question" : "workout";
  }

  async function processSpeech(text: string) {
    if (isExplicitExit(text)) { await say("Okay, talk later."); stopSession(); return; }
    // During set confirmation, "yes", corrections and numbers belong to the workout logger.
    // Otherwise classify every turn so analysis questions can be asked between sets.
    const inSetDialog = pendingRef.current || choicesRef.current.length > 0 ||
      (draftRef.current.exercise !== null && (draftRef.current.weight === null || draftRef.current.reps === null || draftRef.current.unit === null));
    const obviousQuestion = /^(what|how|why|which|when|should|can|could|tell me|explain|show me|compare|am i|do i)\b/i.test(text.trim());
    const intent = inSetDialog && !obviousQuestion ? "workout" : await classifyVoiceIntent(text);
    if (!activeRef.current) return;
    if (intent === "question") {
      // Preserve any in-progress set so the user can resume logging afterward.
      await askPerryIntelligence(text);
      return;
    }
    if (choicesRef.current.length) {
      const chosen = chooseCandidate(text);
      if (chosen) {
        choicesRef.current = [];
        publish({ ...draftRef.current, exercise: chosen });
        await promptForMissing();
        return;
      }
      // User may correct Perry with a NEW exercise at any moment: search again.
      choicesRef.current = [];
      // Do not force an unrelated first/second/third choice.
    }
    const parsed = await interpret(text);
    console.log("[Perry] AI interpretation:", parsed);
    if (!activeRef.current) return;
    if (parsed.action === "stop") {
      // Model must never terminate the session unless the user explicitly said an exit phrase.
      if (!passiveRef.current) await say("I'm here. Tell me your set whenever you're ready.");
      passiveRef.current = true;
      return;
    }
    if (parsed.action === "finish") {
      await say("Finishing your workout now.");
      const finish = onFinishRef.current;
      stopSession(); finish?.(); return;
    }
    if (parsed.action === "cancel") {
      pendingRef.current = false; publish({ ...EMPTY });
      await say("Okay, discarded that draft. Tell me your next set."); return;
    }
    if (parsed.action === "confirm") {
      const item = draftRef.current;
      if (!pendingRef.current || !item.exercise || item.weight === null || item.reps === null || !item.unit) {
        await say("I don't have a complete set to confirm. Tell me the exercise, weight, and reps."); return;
      }
      pendingRef.current = false;
      choicesRef.current = [];
      const converted = item.unit === unitRef.current ? item.weight : roundForInput(fromKg(toKg(item.weight, item.unit), unitRef.current));
      onConfirmRef.current({ exercise: item.exercise, weight: converted, reps: item.reps });
      lastSetRef.current = { ...item };
      publish({ ...EMPTY });
      setConfirmedCount(c => c + 1);
      passiveRef.current = true;
      await say("Set added. I'll listen when you're ready.");
      return;
    }
    if (parsed.action === "repeat") {
      const previous = lastSetRef.current;
      if (!previous) { await say("You haven't logged a set yet. Tell me your first set."); return; }
      publish({ ...previous }); pendingRef.current = true;
      await say(`Repeat ${previous.exercise?.name}, ${previous.weight} ${previous.unit}, ${previous.reps} reps? Say yes to add it.`);
      return;
    }
    const next = { ...draftRef.current };
    pendingRef.current = false;
    if (parsed.exercise) {
      const resolved = await resolveExercise(parsed.exercise);
      if (!resolved.exercise) {
        publish({ ...next, exercise: null });
        if (resolved.ambiguity.length) {
          choicesRef.current = resolved.ambiguity;
          // Preserve already-spoken weight, reps, units while waiting for exercise clarification.
          publish({ ...next, exercise: null,
            weight: parsed.weight ?? next.weight,
            reps: parsed.reps ?? next.reps,
            unit: parsed.unit ?? next.unit });
          await say(`I found ${resolved.ambiguity.map((e, i) => `${["first", "second", "third"][i]}, ${e.name}`).join("; ")}. Which one?`);
        } else await say(`I couldn't find that in your exercise catalog. Can you describe the movement or equipment?`);
        return;
      }
      next.exercise = resolved.exercise;
    }
    if (parsed.weight !== null) next.weight = parsed.weight;
    if (parsed.reps !== null) next.reps = parsed.reps;
    if (parsed.unit !== null) next.unit = parsed.unit;
    publish(next);
    await promptForMissing();
  }

  async function promptForMissing() {
    const next = draftRef.current;
    if (!next.exercise) { await say("Which exercise was that?"); return; }
    if (next.weight === null) { await say(`What weight for ${next.exercise.name}?`); return; }
    if (!next.unit) { await say("Pounds or kilos?"); return; }
    if (next.reps === null) { await say("How many reps?"); return; }
    if (next.weight < 0 || next.weight > 10000 || !Number.isFinite(next.weight) || !Number.isInteger(next.reps) || next.reps < 1 || next.reps > 1000) {
      await say("Check the weight or reps for me."); return;
    }
    pendingRef.current = true;
    await say(`${next.exercise.name}, ${next.weight} ${next.unit}, ${next.reps} reps. Add it?`);
  }

  function interruptPerry() {
    if (!activeRef.current || status !== "speaking") return;
    speechCancelRef.current?.();
    // say() resolves and the existing processAudio finally will resume listening.
  }

  async function startSession() {
    if (disabled || activeRef.current) return;
    activeRef.current = true; passiveRef.current = false; choicesRef.current = [];
    intelligenceConversationRef.current = null;
    setStatus("starting"); setError(""); setTranscript("");
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) throw new Error("Microphone recording is unsupported in this browser.");
      // Create/resume AudioContext from the user-initiated click, which helps Safari.
      const context = new AudioContext();
      audioContextRef.current = context;
      if (context.state === "suspended") await context.resume();
      // Chrome can reuse this stream. Safari will renew it after Perry speaks.
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      if (!activeRef.current) { stream.getTracks().forEach(t => t.stop()); return; }
      streamRef.current = stream;
      await say("Hey! Ask me about your training or tell me what you lifted. I'll confirm each set before logging it.");
      await listen();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Microphone permission denied"); stopSession();
    }
  }

  return (
    <section className="mb-7 rounded-2xl border border-lime-400/20 bg-[#111713] p-5 sm:p-6" aria-label="Hey Perry AI voice coach">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-lime-400">Hey Perry / AI Voice + Fitness Intelligence</p>
          <h2 className="mt-2 text-lg font-semibold text-white">Ask, analyze, and log — hands free</h2>
          <p className="mt-1 text-sm text-gray-400">Ask about your workout history or log a set. Perry confirms sets before adding them.</p>
        </div>
        <div className="flex items-center gap-2">
        {status === "speaking" && <button type="button" onClick={interruptPerry} className="rounded-xl border border-lime-400/60 px-3 py-3 text-sm text-lime-300">Interrupt Perry</button>}
        <button type="button" onClick={() => { if (activeRef.current) stopSession(); else void startSession(); }} disabled={disabled}
          className="inline-flex items-center gap-2 rounded-xl bg-lime-400 px-5 py-3 text-sm font-semibold text-black disabled:opacity-50">
          {status === "off" ? <Mic size={18}/> : status === "thinking" || status === "starting" ? <Loader2 size={18} className="animate-spin"/> : <MicOff size={18}/>}
          {status === "off" ? "Talk to Perry" : "End Perry session"}
        </button></div>
      </div>
      <div className="mt-5 rounded-xl border border-white/10 bg-[#0C120E] p-4">
        <div className="mb-2 flex items-center gap-2 text-xs uppercase tracking-wide text-lime-400">
          {status === "speaking" ? <Volume2 size={15}/> : status === "listening" || status === "resting" ? <Mic size={15}/> : <Loader2 size={15}/>}
          {status === "off" ? "Ready" : status === "listening" ? "Listening" : status === "resting" ? "Waiting quietly for your next set" : status === "thinking" ? "Understanding" : status === "speaking" ? "Perry is speaking" : "Starting"}
        </div>
        <p className="text-sm text-white" aria-live="polite">{assistantMessage}</p>
        {transcript && <p className="mt-3 text-xs text-gray-400">You: “{transcript}”</p>}
        {draftView.exercise && <p className="mt-3 text-sm text-lime-300">Draft: {draftView.exercise.name} · {draftView.weight ?? "?"} {draftView.unit ?? "?"} · {draftView.reps ?? "?"} reps</p>}
        <p className="mt-3 text-xs text-gray-500">{confirmedCount} set(s) added to this workout · Say “finish workout” to save via the existing workout form.</p>
      </div>
      {error && <p role="alert" className="mt-3 text-sm text-red-400">{error}</p>}
      <p className="mt-3 text-xs text-gray-500">Ask about your progress or say your next set when ready. Perry won&apos;t send silent resting audio to transcription. Use Interrupt Perry to skip spoken replies. Audio is sent to the configured transcription provider; recognized text is sent for interpretation. Sets are added only after spoken confirmation. Microphone permission and browser speech output are required. Use headphones to reduce feedback.</p>
    </section>
  );
}
