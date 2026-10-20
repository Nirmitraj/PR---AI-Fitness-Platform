import type { PosePoint, Rep, Sample } from "@/lib/squat-analysis";

export type MovementFrame = {
  time: number;
  knee: number | null;
  hip: number | null;
  torso: number | null;
  quality: number;
};
export type RepMovement = {
  rep: number;
  start: number;
  bottom: number;
  end: number;
  descentSeconds: number;
  ascentSeconds: number;
  kneeAtBottom: number | null;
  hipAtBottom: number | null;
  torsoAtBottom: number | null;
  torsoChangeDegrees: number | null;
  quality: number;
  reliable: boolean;
};
const MIN_VISIBILITY = 0.55;
function visible(p?: PosePoint): p is PosePoint {
  return !!p && (p.visibility ?? 1) >= MIN_VISIBILITY && Number.isFinite(p.x) && Number.isFinite(p.y);
}
function angle(a: PosePoint, b: PosePoint, c: PosePoint): number | null {
  const ux = a.x - b.x, uy = a.y - b.y, vx = c.x - b.x, vy = c.y - b.y;
  const norm = Math.hypot(ux, uy) * Math.hypot(vx, vy);
  if (norm < 1e-8) return null;
  return Math.acos(Math.max(-1, Math.min(1, (ux * vx + uy * vy) / norm))) * 180 / Math.PI;
}
function mean(values: number[]): number | null {
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
}
function jointAngle(points: PosePoint[] | null, triples: number[][]): number | null {
  if (!points) return null;
  const values = triples.flatMap(([a, b, c]) => {
    if (!visible(points[a]) || !visible(points[b]) || !visible(points[c])) return [];
    const value = angle(points[a], points[b], points[c]);
    return value === null ? [] : [value];
  });
  return mean(values);
}
function torsoAngle(points: PosePoint[] | null): number | null {
  if (!points) return null;
  const values: number[] = [];
  for (const [shoulder, hip] of [[11, 23], [12, 24]]) {
    const a = points[shoulder], b = points[hip];
    if (!visible(a) || !visible(b)) continue;
    // 0 = torso vertical; larger values = more torso inclination in the image plane.
    values.push(Math.atan2(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) * 180 / Math.PI);
  }
  return mean(values);
}
export function analyzeMovement(samples: Sample[]): MovementFrame[] {
  return samples.map(s => ({
    time: s.time,
    knee: s.knee,
    hip: jointAngle(s.points, [[11, 23, 25], [12, 24, 26]]),
    torso: torsoAngle(s.points),
    quality: s.quality,
  }));
}
export function closestFrame(frames: MovementFrame[], time: number): MovementFrame | null {
  if (!frames.length) return null;
  let best = frames[0];
  for (const frame of frames) if (Math.abs(frame.time - time) < Math.abs(best.time - time)) best = frame;
  return best;
}
export function analyzeRepetitions(reps: Rep[], frames: MovementFrame[]): RepMovement[] {
  return reps.map((r, idx) => {
    const segment = frames.filter(f => f.time >= r.start - 0.126 && f.time <= r.end + 0.126);
    const bottom = closestFrame(frames, r.bottom);
    const start = closestFrame(frames, r.start);
    const end = closestFrame(frames, r.end);
    const passing = segment.filter(f => f.quality >= 0.75 && f.knee !== null);
    const quality = segment.length ? passing.length / segment.length : 0;
    const torsoChangeDegrees = start?.torso != null && end?.torso != null ? Math.abs(end.torso - start.torso) : null;
    return {
      rep: idx + 1,
      start: r.start, bottom: r.bottom, end: r.end,
      descentSeconds: Math.max(0, r.bottom - r.start),
      ascentSeconds: Math.max(0, r.end - r.bottom),
      kneeAtBottom: bottom?.knee ?? null,
      hipAtBottom: bottom?.hip ?? null,
      torsoAtBottom: bottom?.torso ?? null,
      torsoChangeDegrees,
      quality,
      reliable: quality >= 0.75 && bottom?.knee != null,
    };
  });
}
