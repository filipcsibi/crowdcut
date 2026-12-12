/**
 * Montage planner: cut on the beat between clips that do NOT have to line up in
 * time. One clip (or the show's master recording) provides the continuous
 * sound; the pictures rotate through every source.
 *
 * A source that covers the sound's place in the show is shown in sync. One that
 * does not (it was filmed at another moment, or could not be placed at all) is
 * used as a cutaway, playing forward from where its last shot ended.
 */
import { createHash } from "node:crypto";

export type MontageSource = {
  id: string;
  own: boolean;
  duration: number;
  /** Position on the show timeline, or null when it could not be placed. */
  tStart: number | null;
  quality: number;
};

export type MontageShot = { sourceId: string; seek: number; duration: number };

const MIN_SHOT = 0.7;

export function planMontage(input: {
  sources: MontageSource[];
  /** Beat times in seconds, relative to the start of the sound bed. */
  beats: number[];
  /** Length of the sound bed available. */
  duration: number;
  bed: {
    /** The clip whose own sound is the bed: its pictures always stay in sync with it. */
    sourceId?: string;
    seek: number;
    /** Where the bed starts on the show timeline, when the bed is the master recording. */
    timelineStart: number | null;
  };
  seed: string;
}): { shots: MontageShot[]; duration: number } {
  const bytes = createHash("sha256").update(input.seed).digest();
  let r = 0;
  const rand = () => bytes.readUInt16BE((r++ * 2) % 30) / 65536;

  // --- Cuts -----------------------------------------------------------------
  let beats = input.beats.filter((b) => b >= 0 && b <= input.duration);
  const gaps = beats.slice(1).map((b, i) => b - beats[i]).sort((a, b) => a - b);
  let period = gaps.length ? gaps[Math.floor(gaps.length / 2)] : 0;
  if (beats.length < 4 || period <= 0) {
    // No usable beat (speech, ambience): a steady 1.6 second rhythm.
    period = 0.4;
    beats = [];
    for (let t = 0; t <= input.duration + 1e-6; t += period) beats.push(t);
  }
  let perShot = 4;
  if (4 * period > 3.0) perShot = 2;
  if (2 * period > 3.0) perShot = 1;
  if (4 * period < 1.5) perShot = 8;

  const cuts: number[] = [0];
  let i = beats[0] < 0.25 ? 0 : -1; // the first cut is the start of the clip, on or off a beat
  while (true) {
    let k = perShot;
    if (k >= 2 && rand() < 0.3 && (k / 2) * period >= MIN_SHOT) k = k / 2;
    i += k;
    if (i >= beats.length) break;
    if (beats[i] - cuts[cuts.length - 1] >= MIN_SHOT) cuts.push(beats[i]);
  }
  // End on the last cut so the clip never stops mid-shot, unless that leaves too little.
  let end = cuts[cuts.length - 1];
  if (cuts.length < 2 || end < Math.min(6, input.duration)) end = input.duration;
  if (cuts[cuts.length - 1] !== end) cuts.push(end);

  // --- Which clip for each shot ---------------------------------------------
  const order = [...input.sources].sort((a, b) => Number(b.own) - Number(a.own) || b.quality - a.quality || a.id.localeCompare(b.id));
  const pointer = new Map<string, number>();
  const shots: MontageShot[] = [];
  let turn = 0;
  let prev: string | null = null;

  for (let c = 0; c + 1 < cuts.length; c++) {
    const a = cuts[c];
    const len = cuts[c + 1] - a;
    let chosen: { src: MontageSource; seek: number } | null = null;

    for (let step = 0; step < order.length && !chosen; step++) {
      const src = order[(turn + step) % order.length];
      if (src.id === prev && order.length > 1 && step < order.length - 1) continue;

      let seek: number | null = null;
      if (input.bed.sourceId === src.id) {
        seek = input.bed.seek + a; // the bed's own pictures: always in sync with its sound
      } else if (
        input.bed.timelineStart !== null &&
        src.tStart !== null &&
        src.tStart <= input.bed.timelineStart + a + 1e-6 &&
        src.tStart + src.duration >= input.bed.timelineStart + a + len - 1e-6
      ) {
        seek = input.bed.timelineStart + a - src.tStart; // filmed at this very moment: in sync
      } else if (src.duration >= len + 0.4) {
        // A cutaway: carry on from where this clip's last shot stopped.
        let p: number = pointer.get(src.id) ?? Math.min(0.3, src.duration - len);
        if (p + len > src.duration - 0.1) p = Math.min(0.3, src.duration - len);
        seek = p;
        pointer.set(src.id, p + len);
      }
      if (seek !== null && seek >= 0 && seek + len <= src.duration + 0.05) {
        chosen = { src, seek };
        turn = (turn + step + 1) % order.length;
      }
    }
    if (!chosen) {
      // Nothing fits this shot: stretch the previous one over it.
      const last = shots[shots.length - 1];
      if (last) last.duration += len;
      continue;
    }
    const last = shots[shots.length - 1];
    // Same clip, continuous picture: one shot, not two.
    if (last && last.sourceId === chosen.src.id && Math.abs(last.seek + last.duration - chosen.seek) < 0.05) {
      last.duration += len;
    } else {
      shots.push({ sourceId: chosen.src.id, seek: chosen.seek, duration: len });
    }
    prev = chosen.src.id;
  }
  return { shots, duration: shots.reduce((sum, s) => sum + s.duration, 0) };
}
