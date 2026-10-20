export type ParsedVoiceSet = {
  exerciseQuery: string;
  weight: number;
  reps: number;
  spokenUnit: "kg" | "lbs" | null;
};

/**
 * Deterministic first-pass interpretation. It never saves a set.
 * Ambiguous commands require the user to edit/confirm the preview.
 */
export function parseVoiceSet(input: string): ParsedVoiceSet | null {
  const text = input
    .toLowerCase()
    .replace(/\bhey\s+perry\b[,:]?/g, " ")
    .replace(/[,.!?]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const repsMatch = text.match(/\b(\d{1,3})\s*(?:reps?|repetitions?)\b/) ??
    text.match(/\b(?:for|did|of)\s+(\d{1,3})\s*(?:reps?|repetitions?)?\b/);
  const weightMatch = text.match(/\b(\d+(?:\.\d+)?)\s*(kg|kgs|kilograms?|lbs?|pounds?)\b/);

  if (!repsMatch || !weightMatch) return null;
  const reps = Number(repsMatch[1]);
  const weight = Number(weightMatch[1]);
  if (!Number.isInteger(reps) || reps < 1 || reps > 1000 ||
      !Number.isFinite(weight) || weight < 0 || weight > 10000) return null;

  const spokenUnit = /^(kg|kgs|kilogram)/.test(weightMatch[2]) ? "kg" : "lbs";
  const exerciseQuery = text
    .replace(repsMatch[0], " ")
    .replace(weightMatch[0], " ")
    .replace(/\b(?:i|just|did|do|log|record|add|a|set|sets|of|for|at|with|the|today|please|on|my|workout|finished|completed|pounds|kilograms)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return exerciseQuery ? { exerciseQuery, weight, reps, spokenUnit } : null;
}
