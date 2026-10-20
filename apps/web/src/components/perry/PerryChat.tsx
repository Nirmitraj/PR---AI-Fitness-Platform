"use client";

import { useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowUp,
  BrainCircuit,
  CheckCircle2,
  Database,
  Loader2,
  MessageSquareText,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import Link from "next/link";

type ConversationMessage = {
  id: number;
  role: "user" | "assistant";
  content: string;
  toolsUsed?: string[];
  model?: string;
  failed?: boolean;
};

type AgentResponse = {
  message?: unknown;
  tools_used?: unknown;
  model?: unknown;
  error?: unknown;
  detail?: unknown;
};

const SUGGESTIONS = [
  "What were my last five workouts?",
  "What's my heaviest logged deadlift?",
  "How has my squat progressed in the last 90 days?",
  "What was my most recent workout?",
];

function messageId() {
  // Monotonically increasing ID within a tab; no personal data is stored.
  return Date.now() + Math.floor(Math.random() * 100_000);
}

function friendlyToolName(name: string) {
  return name.replaceAll("_", " ");
}

export default function PerryChat() {
  const [messages, setMessages] = useState<ConversationMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const busyRef = useRef(false);

  async function sendMessage(value?: string) {
    const text = (value ?? draft).trim();
    if (busyRef.current || !text || text.length > 1500) return;

    busyRef.current = true;
    setLoading(true);
    setError("");
    setDraft("");

    // The existing FastAPI chat schema supports at most 8 prior messages.
    const history = messages
      .filter((item) => !item.failed)
      .slice(-8)
      .map(({ role, content }) => ({ role, content: content.slice(0, 1500) }));

    const outgoing: ConversationMessage = {
      id: messageId(),
      role: "user",
      content: text,
    };
    setMessages((current) => [...current, outgoing]);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const response = await fetch("/api/perry/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text, history }),
        signal: controller.signal,
        cache: "no-store",
      });

      const result = (await response.json()) as AgentResponse;
      if (!response.ok) {
        const reason = typeof result.error === "string"
          ? result.error
          : typeof result.detail === "string"
            ? result.detail
            : `Perry is unavailable (HTTP ${response.status}).`;
        throw new Error(reason);
      }
      if (typeof result.message !== "string" || !result.message.trim()) {
        throw new Error("Perry returned an empty answer. Please try again.");
      }
      const toolsUsed = Array.isArray(result.tools_used)
        ? result.tools_used.filter((tool): tool is string => typeof tool === "string").slice(0, 10)
        : [];
      setMessages((current) => [
        ...current,
        {
          id: messageId(),
          role: "assistant",
          content: result.message as string,
          toolsUsed,
          model: typeof result.model === "string" ? result.model : undefined,
        },
      ]);
    } catch (caught) {
      if (!controller.signal.aborted) {
        setError(caught instanceof Error ? caught.message : "Unable to contact Perry.");
        // Exclude failed user turns from subsequent tool context.
        setMessages((current) => current.map((item) =>
          item.id === outgoing.id ? { ...item, failed: true } : item
        ));
      }
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      busyRef.current = false;
      setLoading(false);
      // The new response can take a moment to render.
      requestAnimationFrame(() => bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }));
    }
  }

  function clearConversation() {
    abortRef.current?.abort();
    abortRef.current = null;
    busyRef.current = false;
    setLoading(false);
    setMessages([]);
    setDraft("");
    setError("");
  }

  return (
    <main className="min-h-screen bg-[#0B0F0E] px-4 py-7 text-white sm:px-6 sm:py-10">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link href="/portfolio" className="mb-4 inline-flex items-center gap-2 text-sm text-gray-400 transition hover:text-white">
              <ArrowLeft size={16} /> Back to Portfolio
            </Link>
            <div className="flex items-center gap-3">
              <span className="rounded-2xl border border-lime-400/20 bg-lime-400/10 p-3 text-lime-400">
                <BrainCircuit size={27} />
              </span>
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-lime-400">PR Intelligence</p>
                <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Ask Perry</h1>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={clearConversation}
            disabled={messages.length === 0 && !loading}
            className="inline-flex items-center gap-2 rounded-xl border border-white/10 px-4 py-2.5 text-sm text-gray-300 transition hover:border-white/25 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
          >
            <RotateCcw size={15} /> New conversation
          </button>
        </header>

        <section aria-label="Perry conversation" className="flex min-h-[560px] flex-col overflow-hidden rounded-3xl border border-white/10 bg-[#111713] shadow-2xl shadow-black/20">
          <div className="flex items-center justify-between gap-3 border-b border-white/10 px-5 py-4 sm:px-7">
            <span className="flex items-center gap-2 text-sm font-medium text-gray-200">
              <span className="h-2 w-2 rounded-full bg-lime-400" />
              Fitness intelligence
            </span>
            <span className="inline-flex items-center gap-1.5 text-xs text-gray-400">
              <ShieldCheck size={14} /> Your workout data
            </span>
          </div>

          <div role="log" aria-live="polite" aria-relevant="additions" className="flex-1 space-y-6 px-4 py-7 sm:px-8">
            {messages.length === 0 && (
              <div className="mx-auto max-w-2xl space-y-7 py-10 text-center">
                <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-lime-400/10 text-lime-400">
                  <Sparkles size={27} />
                </span>
                <div className="space-y-2">
                  <h2 className="text-xl font-semibold">Your training, explained.</h2>
                  <p className="text-sm leading-6 text-gray-400">
                    Ask about your logged workouts, personal records, and exercise progress. Perry looks up your actual data before answering.
                  </p>
                </div>
                <div className="grid gap-2 text-left sm:grid-cols-2">
                  {SUGGESTIONS.map((suggestion) => (
                    <button
                      type="button"
                      key={suggestion}
                      onClick={() => void sendMessage(suggestion)}
                      disabled={loading}
                      className="rounded-xl border border-white/10 bg-[#19201B] px-4 py-3 text-left text-sm text-gray-200 transition hover:border-lime-400/40 hover:bg-[#202B22] disabled:opacity-50"
                    >
                      <MessageSquareText size={15} className="mb-2 text-lime-400" />
                      {suggestion}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((item) => (
              <div key={item.id} className={`flex ${item.role === "user" ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-[92%] rounded-2xl px-4 py-3 sm:max-w-[82%] ${item.role === "user" ? "bg-lime-400 text-[#081008]" : "border border-white/10 bg-[#1A221D] text-gray-100"}`}>
                  <p className={`mb-1.5 text-[11px] font-semibold uppercase tracking-wider ${item.role === "user" ? "text-[#31450E]" : "text-lime-400"}`}>
                    {item.role === "user" ? "You" : "Perry"}
                  </p>
                  <p className="whitespace-pre-wrap break-words text-sm leading-7">{item.content}</p>
                  {item.failed && <p className="mt-2 text-xs text-red-800">Not delivered successfully</p>}
                  {item.role === "assistant" && !!item.toolsUsed?.length && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-white/10 pt-3">
                      <Database size={13} className="text-lime-400" />
                      {item.toolsUsed.map((tool, i) => (
                        <span key={`${tool}-${i}`} className="rounded-lg bg-white/5 px-2 py-1 text-[11px] text-gray-400">
                          {friendlyToolName(tool)}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}

            {loading && (
              <div className="flex items-center gap-3 text-sm text-gray-400">
                <span className="rounded-xl border border-white/10 bg-[#1A221D] p-2.5 text-lime-400"><Loader2 size={17} className="animate-spin" /></span>
                Perry is checking your workout data…
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          <div className="border-t border-white/10 bg-[#0F1511] p-4 sm:p-6">
            {error && (
              <div role="alert" className="mb-3 rounded-xl border border-red-400/20 bg-red-400/10 p-3 text-sm text-red-300">
                {error}
              </div>
            )}
            <form onSubmit={(event) => { event.preventDefault(); void sendMessage(); }} className="flex items-end gap-3 rounded-2xl border border-white/15 bg-[#19211B] p-2 focus-within:border-lime-400/50">
              <textarea
                aria-label="Ask Perry about your training"
                rows={2}
                maxLength={1500}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    void sendMessage();
                  }
                }}
                placeholder="Ask Perry about your workouts, PRs, or progress…"
                disabled={loading}
                className="min-h-12 max-h-40 flex-1 resize-y bg-transparent px-3 py-2 text-sm text-white outline-none placeholder:text-gray-500 disabled:opacity-60"
              />
              <button
                type="submit"
                aria-label="Send message"
                disabled={!draft.trim() || loading}
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-lime-400 text-[#0A100B] transition hover:bg-lime-300 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {loading ? <Loader2 size={19} className="animate-spin" /> : <ArrowUp size={19} />}
              </button>
            </form>
            <div className="mt-3 flex items-center justify-between gap-2 text-xs text-gray-500">
              <span>Enter to send · Shift+Enter for a new line</span>
              <span className="flex items-center gap-1"><CheckCircle2 size={13} /> Read-only tools</span>
            </div>
          </div>
        </section>
        <p className="text-center text-xs text-gray-500">
          Perry uses your saved training data. Estimates are not tested max lifts. Chat history stays in this tab until you leave or clear it.
        </p>
      </div>
    </main>
  );
}
