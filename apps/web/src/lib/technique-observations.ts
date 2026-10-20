import type { MovementFrame, RepMovement } from "@/lib/movement-analysis";

export type TechniqueObservation = {
  id: string;
  title: string;
  detail: string;
  evidence: string;
  time: number;
  rep: number;
  kind: "comparison" | "movement" | "tracking";
  caution?: string;
};

const round = (n: number, digits = 1) => n.toFixed(digits);
const reliableFor = (r: RepMovement, metric: "kneeAtBottom" | "torsoAtBottom") =>
  r.quality >= 0.75 && r[metric] !== null;

function segment(frames: MovementFrame[], start: number, end: number): MovementFrame[] {
  return frames.filter(f => f.time >= start - 0.065 && f.time <= end + 0.065);
}
function sampledTorsoRange(frames: MovementFrame[]): number | null {
  const values = frames.filter(f => f.quality >= 0.75 && f.torso !== null).map(f => f.torso as number);
  if (values.length < 4) return null;
  return Math.max(...values) - Math.min(...values);
}

export function createTechniqueObservations(reps: RepMovement[], frames: MovementFrame[]): TechniqueObservation[] {
  const notes: TechniqueObservation[] = [];
  const reliable = reps.filter(r => r.reliable);
  if (!reps.length) return notes;

  if (reliable.length < 2) {
    notes.push({ id: "limited-comparison", kind: "tracking", title: "Not enough comparable repetitions", detail: "At least two repetitions with good landmark tracking are needed for reliable rep-to-rep comparison.", evidence: `${reliable.length} of ${reps.length} detected reps meet the tracking threshold.`, rep: reps[0].rep, time: reps[0].bottom });
  } else {
    const depthReps = reliable.filter(r => reliableFor(r, "kneeAtBottom"));
    if (depthReps.length >= 2) {
      const smallest = depthReps.reduce((a,b) => (a.kneeAtBottom as number) < (b.kneeAtBottom as number) ? a : b);
      const largest = depthReps.reduce((a,b) => (a.kneeAtBottom as number) > (b.kneeAtBottom as number) ? a : b);
      const difference = (largest.kneeAtBottom as number) - (smallest.kneeAtBottom as number);
      notes.push({ id: "bottom-angle-comparison", kind: "comparison", title: difference >= 10 ? "Bottom-position knee angles vary" : "Bottom-position knee angles are similar", detail: difference >= 10 ? `Estimated bottom-position knee angles differ by ${round(difference)}° across tracked repetitions. Inspect the highlighted moments to see whether this is a consistent change or a camera/landmark artifact.` : `Estimated bottom-position knee angles are within ${round(difference)}° across tracked repetitions.`, evidence: `Rep ${smallest.rep}: ${round(smallest.kneeAtBottom as number)}° at ${round(smallest.bottom)}s; rep ${largest.rep}: ${round(largest.kneeAtBottom as number)}° at ${round(largest.bottom)}s.`, time: largest.bottom, rep: largest.rep, caution: "2D knee angle is not a direct measure of true squat depth." });
    }
    const fastest = reliable.reduce((a,b) => a.ascentSeconds < b.ascentSeconds ? a : b);
    const slowest = reliable.reduce((a,b) => a.ascentSeconds > b.ascentSeconds ? a : b);
    const gap = slowest.ascentSeconds - fastest.ascentSeconds;
    if (gap >= 0.45 && fastest.ascentSeconds >= 0.15) notes.push({ id: "ascent-timing", kind: "comparison", title: "Ascent times differ between reps", detail: `The detected ascent phase varied by ${round(gap, 2)}s. A slower repetition alone does not establish fatigue or poor technique.`, evidence: `Rep ${fastest.rep}: ${round(fastest.ascentSeconds, 2)}s; rep ${slowest.rep}: ${round(slowest.ascentSeconds, 2)}s.`, time: slowest.bottom, rep: slowest.rep });
  }

  for (const rep of reliable) {
    const ascent = segment(frames, rep.bottom, rep.end);
    const torsoRange = sampledTorsoRange(ascent);
    if (torsoRange !== null && torsoRange >= 12) notes.push({ id: `torso-change-${rep.rep}`, kind: "movement", title: `Rep ${rep.rep}: torso inclination changes during ascent`, detail: `The torso's estimated image-plane inclination spans ${round(torsoRange)}° during the detected ascent. Review this motion in the video; it is not by itself evidence of unsafe form.`, evidence: `Rep ${rep.rep}, ${round(rep.bottom)}s–${round(rep.end)}s.`, rep: rep.rep, time: rep.bottom, caution: "Camera motion and landmark jitter can affect this measurement." });
  }

  const lowQuality = reps.filter(r => !r.reliable);
  if (lowQuality.length) notes.push({ id: "low-quality", kind: "tracking", title: "Some reps have limited tracking", detail: "Measurements from these repetitions are excluded from technique comparisons.", evidence: `Lower-confidence repetitions: ${lowQuality.map(r => r.rep).join(", ")}.`, rep: lowQuality[0].rep, time: lowQuality[0].bottom });

  if (!notes.length) notes.push({ id: "no-flags", kind: "movement", title: "No notable differences detected by these checks", detail: "The limited measurements did not exceed our comparison thresholds. This does not certify technique quality or safety.", evidence: `${reliable.length} repetitions had sufficient tracking for comparison.`, time: reliable[0]?.bottom ?? reps[0].bottom, rep: reliable[0]?.rep ?? reps[0].rep });
  return notes;
}
