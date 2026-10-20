import { auth } from "@clerk/nextjs/server";

type Intent = "question" | "workout";

function safeFallback(text: string): Intent {
  const value = text.trim().toLowerCase();
  if (/\b(log|add|record|track|did|just did|finished a set|another set|same exercise|repeat that set|finish workout|end workout)\b/.test(value)) return "workout";
  if (/^(what|how|why|which|when|should|can|could|tell me|explain|show me|compare|am i|do i)\b/.test(value) || value.endsWith("?")) return "question";
  return "workout"; // Fail safe: never implicitly write workout data.
}

export async function POST(request: Request) {
  const { userId } = await auth();
  if (!userId) return Response.json({ error: "Authentication required" }, { status: 401 });
  let text: string;
  try {
    const payload: unknown = await request.json();
    if (!payload || typeof payload !== "object" || !("text" in payload) || typeof payload.text !== "string") throw Error();
    text = payload.text.trim();
    if (!text || text.length > 1500) throw Error();
  } catch {
    return Response.json({ error: "Invalid spoken text" }, { status: 400 });
  }

  // Explicit workout commands take priority, even when framed as a question.
  if (/\b(?:log|record|add|track)\s+(?:my\s+|a\s+|another\s+|that\s+|the\s+)?(?:set|workout|exercise|reps?|\d)/i.test(text) ||
      /\b(?:finish|save|end)\s+(?:my\s+|the\s+)?workout\b/i.test(text)) {
    return Response.json({ intent: "workout" satisfies Intent });
  }

  const key = process.env.OPENROUTER_API_KEY;
  if (!key) return Response.json({ intent: safeFallback(text), fallback: true });
  try {
    const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: process.env.PERRY_CHAT_MODEL ?? "openai/gpt-4o-mini",
        temperature: 0,
        max_tokens: 12,
        messages: [
          { role: "system", content: "Classify a fitness voice utterance for an app with two capabilities. Reply with only QUESTION or WORKOUT. QUESTION: asking about records, statistics, coaching, form, workouts, fitness advice, or off-topic general knowledge (the fitness-only answering agent will refuse the latter). WORKOUT: reporting a completed set, supplying weight/reps/exercise, correcting a proposed exercise, confirming/canceling a proposed set, asking to log a set, finishing the current workout, saying goodbye. No explanations." },
          { role: "user", content: text },
        ],
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) throw Error(`Classifier status ${response.status}`);
    const data = await response.json() as { choices?: Array<{message?: {content?:string}}> };
    const answer = data.choices?.[0]?.message?.content?.trim().toUpperCase() ?? "";
    if (answer.startsWith("QUESTION")) return Response.json({ intent: "question" satisfies Intent });
    if (answer.startsWith("WORKOUT")) return Response.json({ intent: "workout" satisfies Intent });
    throw Error("Unexpected classifier response");
  } catch (error) {
    console.error("[Perry] Voice intent fallback:", error instanceof Error ? error.message : "Unknown error");
    return Response.json({ intent: safeFallback(text), fallback: true });
  }
}
