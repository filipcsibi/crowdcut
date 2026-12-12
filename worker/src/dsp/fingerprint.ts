/**
 * Audio sync by landmark fingerprinting (the idea behind Shazam).
 *
 * Phones record a concert with crushed dynamics, crowd noise and a different
 * EQ than the soundboard, so waveforms never line up. Spectral PEAKS survive
 * all of that. We hash pairs of nearby peaks (freq1, freq2, time gap), look
 * each hash up in the reference index, and every hit votes for a time offset.
 * The true offset collects a tall spike of votes; everything else is noise.
 */
import { spectrogram } from "./fft.js";

const SIZE = 512; // 64 ms at 8 kHz
const HOP = 128; // 16 ms: the resolution of a match
const BIN_LO = 8; // ~125 Hz
const BIN_HI = 200; // ~3.1 kHz
const NEIGH_T = 4; // peak must dominate +-4 frames ...
const NEIGH_F = 7; // ... and +-7 bins
const PEAKS_PER_SECOND = 50;
const FAN_OUT = 10;
const MIN_DT = 2;
const MAX_DT = 63;
const MAX_DF = 63;

export const FRAME_SECONDS = HOP / 8000;

type Peak = { t: number; f: number; m: number };

function findPeaks(samples: Float32Array, sampleRate: number): Peak[] {
  const spec = spectrogram(samples, sampleRate, SIZE, HOP);
  const { data, frames, bins } = spec;
  const width = BIN_HI - BIN_LO;
  if (frames === 0) return [];

  // Separable max filter: first along frequency, then along time.
  const maxF = new Float32Array(frames * width);
  for (let t = 0; t < frames; t++) {
    const row = t * bins + BIN_LO;
    for (let f = 0; f < width; f++) {
      let m = -Infinity;
      const lo = Math.max(0, f - NEIGH_F);
      const hi = Math.min(width - 1, f + NEIGH_F);
      for (let k = lo; k <= hi; k++) if (data[row + k] > m) m = data[row + k];
      maxF[t * width + f] = m;
    }
  }

  const perSecond = Math.round(sampleRate / HOP);
  const peaks: Peak[] = [];
  let bucket: Peak[] = [];
  let bucketIndex = 0;
  const flush = () => {
    bucket.sort((a, b) => b.m - a.m);
    for (const p of bucket.slice(0, PEAKS_PER_SECOND)) peaks.push(p);
    bucket = [];
  };

  for (let t = 0; t < frames; t++) {
    if (Math.floor(t / perSecond) !== bucketIndex) {
      flush();
      bucketIndex = Math.floor(t / perSecond);
    }
    // Loudness floor for this frame: ignore peaks buried in silence.
    let mean = 0;
    for (let f = 0; f < width; f++) mean += data[t * bins + BIN_LO + f];
    mean /= width;

    const lo = Math.max(0, t - NEIGH_T);
    const hi = Math.min(frames - 1, t + NEIGH_T);
    for (let f = 0; f < width; f++) {
      const v = data[t * bins + BIN_LO + f];
      if (v < mean + 1.5 || v < maxF[t * width + f]) continue;
      let isMax = true;
      for (let k = lo; k <= hi; k++) {
        if (maxF[k * width + f] > v) {
          isMax = false;
          break;
        }
      }
      if (isMax) bucket.push({ t, f, m: v });
    }
  }
  flush();
  peaks.sort((a, b) => a.t - b.t || a.f - b.f);
  return peaks;
}

/** Each hash packs (f1, f2, dt). Returns parallel arrays of hash and anchor frame. */
function hashPeaks(peaks: Peak[]): { hashes: Uint32Array; times: Uint32Array } {
  const hashes: number[] = [];
  const times: number[] = [];
  for (let i = 0; i < peaks.length; i++) {
    const a = peaks[i];
    let used = 0;
    for (let j = i + 1; j < peaks.length && used < FAN_OUT; j++) {
      const b = peaks[j];
      const dt = b.t - a.t;
      if (dt < MIN_DT) continue;
      if (dt > MAX_DT) break;
      if (Math.abs(b.f - a.f) > MAX_DF) continue;
      hashes.push((a.f << 14) | (b.f << 6) | dt);
      times.push(a.t);
      used++;
    }
  }
  return { hashes: Uint32Array.from(hashes), times: Uint32Array.from(times) };
}

export type FingerprintIndex = {
  /** Sorted by hash. */
  hashes: Uint32Array;
  times: Uint32Array;
  /** Reference duration in seconds. */
  duration: number;
};

export function buildIndex(samples: Float32Array, sampleRate = 8000): FingerprintIndex {
  const { hashes, times } = hashPeaks(findPeaks(samples, sampleRate));
  const order = Uint32Array.from(hashes.keys()).sort((a, b) => hashes[a] - hashes[b] || times[a] - times[b]);
  return {
    hashes: order.map((i) => hashes[i]),
    times: order.map((i) => times[i]),
    duration: samples.length / sampleRate,
  };
}

const MAGIC = 0x43435031; // "CCP1"

export function serializeIndex(index: FingerprintIndex): Buffer {
  const n = index.hashes.length;
  const buf = Buffer.alloc(16 + n * 8);
  buf.writeUInt32LE(MAGIC, 0);
  buf.writeUInt32LE(n, 4);
  buf.writeDoubleLE(index.duration, 8);
  Buffer.from(index.hashes.buffer, index.hashes.byteOffset, n * 4).copy(buf, 16);
  Buffer.from(index.times.buffer, index.times.byteOffset, n * 4).copy(buf, 16 + n * 4);
  return buf;
}

export function deserializeIndex(buf: Buffer): FingerprintIndex {
  if (buf.readUInt32LE(0) !== MAGIC) throw new Error("Not a CrowdCut fingerprint file");
  const n = buf.readUInt32LE(4);
  const hashes = new Uint32Array(n);
  const times = new Uint32Array(n);
  Buffer.from(hashes.buffer).set(buf.subarray(16, 16 + n * 4));
  Buffer.from(times.buffer).set(buf.subarray(16 + n * 4, 16 + n * 8));
  return { hashes, times, duration: buf.readDoubleLE(8) };
}

function lowerBound(arr: Uint32Array, value: number) {
  let lo = 0;
  let hi = arr.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (arr[mid] < value) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

export type Match = {
  /** Where the query starts on the reference timeline, in seconds. Can be negative. */
  offset: number;
  /** Hash votes agreeing on that offset. */
  votes: number;
  /** Votes of the best unrelated offset: the noise floor. */
  runnerUp: number;
  /** 0..1. At or above MATCH_THRESHOLD the match is safe to use. */
  confidence: number;
  queryHashes: number;
};

export const MATCH_THRESHOLD = 0.5;

/**
 * Find where `query` sits inside the reference. Returns null when nothing lines up.
 *
 * `window` restricts the search to offsets between [min, max] seconds. Use it
 * when the phone's capture time says roughly when the clip was filmed: a DJ set
 * can replay the same bars twice and only the clock can tell them apart.
 */
export function matchQuery(
  index: FingerprintIndex,
  query: Float32Array,
  sampleRate = 8000,
  window?: [number, number],
): Match | null {
  const q = hashPeaks(findPeaks(query, sampleRate));
  if (q.hashes.length === 0) return null;

  const minDelta = window ? Math.floor((window[0] * sampleRate) / HOP) : null;
  const maxDelta = window ? Math.ceil((window[1] * sampleRate) / HOP) : null;
  const votes = new Map<number, number>();
  for (let i = 0; i < q.hashes.length; i++) {
    const h = q.hashes[i];
    for (let j = lowerBound(index.hashes, h); j < index.hashes.length && index.hashes[j] === h; j++) {
      const delta = index.times[j] - q.times[i];
      if (minDelta !== null && (delta < minDelta || delta > maxDelta!)) continue;
      votes.set(delta, (votes.get(delta) ?? 0) + 1);
    }
  }
  if (votes.size === 0) return null;

  // A true match smears over neighbouring frames: score each offset with its neighbours.
  let best = 0;
  let bestDelta = 0;
  for (const [delta, count] of votes) {
    const score = count + (votes.get(delta - 1) ?? 0) + (votes.get(delta + 1) ?? 0);
    if (score > best) {
      best = score;
      bestDelta = delta;
    }
  }
  let runnerUp = 0;
  for (const [delta, count] of votes) {
    if (Math.abs(delta - bestDelta) <= 3) continue;
    const score = count + (votes.get(delta - 1) ?? 0) + (votes.get(delta + 1) ?? 0);
    if (score > runnerUp) runnerUp = score;
  }

  // Sub-frame offset: vote-weighted centre of the spike.
  let weight = 0;
  let centre = 0;
  for (let d = bestDelta - 1; d <= bestDelta + 1; d++) {
    const c = votes.get(d) ?? 0;
    weight += c;
    centre += c * d;
  }
  const offset = ((centre / weight) * HOP) / sampleRate;

  // Confident when the spike is tall in absolute terms AND clearly above the noise floor.
  const ratio = best / Math.max(1, runnerUp);
  // What separates a real match from a look-alike is the RATIO, not the raw votes.
  // Measured on synthetic phone recordings with loud crowd noise:
  //   - the true position scores 1.5x to 4x the best other offset;
  //   - a different song with the same tempo and the same drums collects just as many
  //     votes (drum hits repeat every bar) but smeared over many offsets: ratio 1.0-1.2;
  //   - unrelated audio stays under ~6 votes.
  // So: a handful of votes at least, and a clear lead over the runner-up.
  const confidence = Math.max(0, Math.min(1, (best - 6) / 10)) * Math.max(0, Math.min(1, (ratio - 1.25) / 0.5));
  return { offset, votes: best, runnerUp, confidence, queryHashes: q.hashes.length };
}
