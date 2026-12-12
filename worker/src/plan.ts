/**
 * Edit planner: which seconds of the show become the aftermovie, where the
 * cuts fall, and which camera is on screen for each shot. Pure and
 * deterministic: same inputs and seed always give the same edit.
 */
import { createHash } from "node:crypto";
import { ENERGY_STEP } from "./dsp/beats.js";

export type Angle = {
  id: string;
  /** null for the organiser's official cameras */
  creatorId: string | null;
  handle: string | null;
  source: "official" | "fan";
  /** Position on the show timeline, seconds */
  start: number;
  end: number;
  /** 0..1, from the AI shot review. 0.5 when unknown. */
  quality: number;
};

export type Timeline = {
  duration: number;
  beats: number[];
  /** Loudness per ENERGY_STEP seconds, 0..1 */
  energy: number[];
  /** AI-picked highlights, optional */
  moments?: { start: number; end: number; hook_potential: number }[];
};

export type Shot = { angleId: string; from: number; to: number };

export type EditPlan = {
  start: number;
  end: number;
  shots: Shot[];
  /** Distinct cameras used */
  angleCount: number;
  /** Seconds of the fan's own footage on screen */
  ownSeconds: number;
  /** Other fans whose footage appears: they get credit and points */
  contributors: { creatorId: string; handle: string | null; seconds: number }[];
  bpm: number;
};

const STEP = ENERGY_STEP;
const MIN_SHOT = 0.7;

function prng(seed: string) {
  const bytes = createHash("sha256").update(seed).digest();
  let i = 0;
  return () => {
    const v = bytes.readUInt16BE((i * 2) % 30) / 65536;
    i++;
    return v;
  };
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : 0;
};

export function planEdit(input: {
  timeline: Timeline;
  angles: Angle[];
  /** The fan this aftermovie is for. Their own footage is favoured. */
  fanId: string;
  seed: string;
  /** n-th aftermovie of this fan on this event: picks a different part of the show. */
  n: number;
  targetSeconds?: number;
  minSeconds?: number;
}): EditPlan | null {
  const { timeline, fanId } = input;
  const angles = input.angles.filter((a) => a.end - a.start >= MIN_SHOT);
  if (angles.length === 0) return null;
  const rand = prng(input.seed);
  const own = angles.filter((a) => a.creatorId === fanId);

  // --- 1. Which part of the show? -----------------------------------------
  const steps = Math.ceil(timeline.duration / STEP);
  const any = new Uint8Array(steps);
  const mine = new Uint8Array(steps);
  const count = new Uint8Array(steps);
  for (const a of angles) {
    const lo = Math.max(0, Math.ceil(a.start / STEP));
    const hi = Math.min(steps, Math.floor(a.end / STEP));
    for (let i = lo; i < hi; i++) {
      any[i] = 1;
      if (a.creatorId === fanId) mine[i] = 1;
      if (count[i] < 255) count[i]++;
    }
  }
  const bonus = new Float32Array(steps);
  for (const m of timeline.moments ?? []) {
    for (let i = Math.max(0, Math.floor(m.start / STEP)); i < Math.min(steps, Math.ceil(m.end / STEP)); i++) {
      bonus[i] = Math.max(bonus[i], m.hook_potential / 100);
    }
  }
  const ownTotal = mine.reduce((a, b) => a + b, 0);

  type Candidate = { start: number; len: number; score: number };
  let candidates: Candidate[] = [];
  const target = input.targetSeconds ?? 18;
  const minLen = input.minSeconds ?? 6;
  for (let len = target; len >= minLen && candidates.length === 0; len -= 2) {
    const w = Math.round(len / STEP);
    const needOwn = Math.min(ownTotal, Math.round(3 / STEP));
    for (let s = 0; s + w <= steps; s++) {
      let covered = 0;
      let ownCov = 0;
      let score = 0;
      for (let i = s; i < s + w; i++) {
        covered += any[i];
        ownCov += mine[i];
        score += (timeline.energy[i] ?? 0) + 2 * mine[i] + 0.3 * Math.min(count[i], 4) + bonus[i];
      }
      if (covered < w || ownCov < needOwn) continue;
      candidates.push({ start: s * STEP, len, score });
    }
  }
  if (candidates.length === 0) return null;

  // Best windows that do not overlap much: the n-th aftermovie gets the n-th one.
  candidates.sort((a, b) => b.score - a.score);
  const picks: Candidate[] = [];
  for (const c of candidates) {
    if (picks.every((p) => Math.abs(p.start - c.start) >= c.len * 0.6)) picks.push(c);
    if (picks.length > input.n % 8) break;
  }
  const chosen = picks[input.n % picks.length];

  // --- 2. Where do the cuts fall? -----------------------------------------
  let beats = timeline.beats.filter((b) => b >= chosen.start - 0.01 && b <= chosen.start + chosen.len + 0.01);
  let period = median(beats.slice(1).map((b, i) => b - beats[i]));
  if (beats.length < 4 || period <= 0) {
    // No usable beat grid (speech, ambient): cut on a steady half-second grid.
    period = 0.5;
    beats = [];
    for (let t = chosen.start; t <= chosen.start + chosen.len + 1e-6; t += period) beats.push(t);
  }
  const bpm = Math.round(600 / period) / 10;
  const start = beats[0];
  const end = beats[beats.length - 1];

  // Beats per shot so a shot lasts about two seconds.
  let perShot = 4;
  if (4 * period > 3.0) perShot = 2;
  if (2 * period > 3.0) perShot = 1;
  if (4 * period < 1.5) perShot = 8;

  const energyAt = (t: number) => timeline.energy[Math.floor(t / STEP)] ?? 0;
  const sorted = [...timeline.energy].sort((a, b) => a - b);
  const loud = sorted[Math.floor(sorted.length * 0.75)] ?? 1;

  const cuts: number[] = [start];
  let i = 0;
  while (i < beats.length - 1) {
    // On the loudest parts the cuts come twice as fast.
    let k = perShot;
    if (k >= 2 && energyAt(beats[i]) >= loud && rand() < 0.7 && (k / 2) * period >= MIN_SHOT) k = k / 2;
    else if (rand() < 0.15) k = perShot * 2;
    i = Math.min(beats.length - 1, i + k);
    // Never leave a sliver at the end.
    if (end - beats[i] < MIN_SHOT) i = beats.length - 1;
    cuts.push(beats[i]);
  }

  // --- 3. Which camera for each shot? -------------------------------------
  const shots: Shot[] = [];
  const lastUsed = new Map<string, number>();
  let ownSeconds = 0;
  let cursor = start;
  let cutIndex = 1;
  let guard = 0;
  while (cursor < end - 1e-6 && guard++ < 500) {
    const to = cuts[cutIndex];
    const elapsed = cursor - start;
    const prev = shots[shots.length - 1]?.angleId;

    const full = angles.filter((a) => a.start <= cursor + 1e-6 && a.end >= to - 1e-6);
    const pick = (pool: Angle[]) => {
      let best: Angle | null = null;
      let bestScore = -Infinity;
      for (const a of pool) {
        let s = a.quality + rand() * 0.25;
        const isOwn = a.creatorId === fanId;
        // Open on the fan's own shot and keep it on screen close to half the time.
        if (isOwn) s += shots.length === 0 ? 5 : ownSeconds / Math.max(0.1, elapsed) < 0.45 ? 1.2 : -0.3;
        if (a.id === prev) s -= 2;
        else if (prev && sameCamera(a, angles.find((x) => x.id === prev)!)) s -= 1.5;
        s += Math.min(1, (shots.length - (lastUsed.get(a.id) ?? -10)) / 6) * 0.6;
        if (a.source === "official") s += 0.2;
        if (s > bestScore) {
          bestScore = s;
          best = a;
        }
      }
      return best!;
    };

    let angle: Angle;
    let shotEnd = to;
    if (full.length > 0) {
      angle = pick(full);
    } else {
      // Nobody filmed the whole shot: take whoever lasts longest and cut when they stop.
      const partial = angles.filter((a) => a.start <= cursor + 1e-6 && a.end >= cursor + MIN_SHOT);
      if (partial.length === 0) break;
      const longest = Math.max(...partial.map((a) => a.end));
      angle = pick(partial.filter((a) => a.end >= longest - 0.25));
      shotEnd = Math.min(to, angle.end);
    }

    const last = shots[shots.length - 1];
    if (last && last.angleId === angle.id) last.to = shotEnd;
    else shots.push({ angleId: angle.id, from: cursor, to: shotEnd });
    lastUsed.set(angle.id, shots.length);
    if (angle.creatorId === fanId) ownSeconds += shotEnd - cursor;
    cursor = shotEnd;
    if (cursor >= to - 1e-6) cutIndex = Math.min(cuts.length - 1, cutIndex + 1);
  }
  if (shots.length === 0) return null;
  const realEnd = shots[shots.length - 1].to;
  if (realEnd - start < Math.min(minLen, chosen.len) - 0.5) return null;

  const byId = new Map(angles.map((a) => [a.id, a]));
  const credit = new Map<string, { creatorId: string; handle: string | null; seconds: number }>();
  for (const s of shots) {
    const a = byId.get(s.angleId)!;
    if (!a.creatorId || a.creatorId === fanId) continue;
    const c = credit.get(a.creatorId) ?? { creatorId: a.creatorId, handle: a.handle, seconds: 0 };
    c.seconds += s.to - s.from;
    credit.set(a.creatorId, c);
  }

  return {
    start,
    end: realEnd,
    shots,
    angleCount: new Set(shots.map((s) => cameraKey(byId.get(s.angleId)!))).size,
    ownSeconds: Math.round(ownSeconds * 10) / 10,
    contributors: [...credit.values()].sort((a, b) => b.seconds - a.seconds),
    bpm,
  };
}

/** Official footage is stored in chunks: two chunks of one camera are the same angle. */
function cameraKey(a: Angle) {
  return a.source === "official" ? `official:${a.id.split("#")[0]}` : `fan:${a.creatorId}:${a.id}`;
}
function sameCamera(a: Angle, b: Angle) {
  return cameraKey(a) === cameraKey(b);
}
