/**
 * Beat tracking and loudness curve of the master audio.
 * Onset envelope (spectral flux) -> tempo by autocorrelation -> beat grid by
 * dynamic programming (Ellis 2007): beats land on onsets while keeping a steady period.
 */
import { spectrogram } from "./fft.js";

const SIZE = 512;
const HOP = 80; // 10 ms at 8 kHz
const ENV_RATE = 8000 / HOP;

export type BeatInfo = {
  bpm: number;
  /** Beat times in seconds. */
  beats: number[];
  /** Loudness per ENERGY_STEP seconds, normalised 0..1. */
  energy: number[];
};

export const ENERGY_STEP = 0.5;

export function analyzeBeats(samples: Float32Array, sampleRate = 8000): BeatInfo {
  const spec = spectrogram(samples, sampleRate, SIZE, HOP);
  const { data, frames, bins } = spec;
  if (frames < ENV_RATE * 4) return { bpm: 0, beats: [], energy: energyCurve(samples, sampleRate) };

  // Spectral flux: how much louder each bin got since the previous frame.
  const env = new Float32Array(frames);
  for (let t = 1; t < frames; t++) {
    let flux = 0;
    for (let b = 2; b < bins; b++) {
      const d = data[t * bins + b] - data[(t - 1) * bins + b];
      if (d > 0) flux += d;
    }
    env[t] = flux;
  }
  // Remove the slow trend, keep the punches.
  const half = Math.round(ENV_RATE * 0.4);
  const local = new Float32Array(frames);
  let sum = 0;
  for (let t = 0; t < frames; t++) {
    sum += env[t];
    if (t >= 2 * half) sum -= env[t - 2 * half];
    local[Math.max(0, t - half)] = sum / Math.min(t + 1, 2 * half);
  }
  let peak = 1e-9;
  for (let t = 0; t < frames; t++) {
    env[t] = Math.max(0, env[t] - local[t]);
    if (env[t] > peak) peak = env[t];
  }
  for (let t = 0; t < frames; t++) env[t] /= peak;

  // Tempo: autocorrelation, with a gentle preference for ~120 BPM to settle octave ties.
  const minLag = Math.round((60 / 190) * ENV_RATE);
  const maxLag = Math.round((60 / 65) * ENV_RATE);
  let bestLag = minLag;
  let bestScore = -Infinity;
  const span = Math.min(frames, Math.round(ENV_RATE * 90));
  for (let lag = minLag; lag <= maxLag; lag++) {
    let acc = 0;
    for (let t = lag; t < span; t++) acc += env[t] * env[t - lag];
    const bpm = (60 * ENV_RATE) / lag;
    const prior = Math.exp(-0.5 * Math.pow(Math.log2(bpm / 120) / 0.9, 2));
    const score = (acc / (span - lag)) * prior;
    if (score > bestScore) {
      bestScore = score;
      bestLag = lag;
    }
  }
  const period = bestLag;

  // Dynamic programming over beat positions.
  const alpha = 6;
  const score = new Float32Array(frames);
  const back = new Int32Array(frames).fill(-1);
  for (let t = 0; t < frames; t++) {
    let bestPrev = -1;
    let bestVal = 0;
    const lo = Math.max(0, t - 2 * period);
    const hi = t - Math.round(period / 2);
    for (let p = lo; p <= hi; p++) {
      const log = Math.log((t - p) / period);
      const val = score[p] - alpha * log * log;
      if (bestPrev < 0 || val > bestVal) {
        bestVal = val;
        bestPrev = p;
      }
    }
    score[t] = env[t] + (bestPrev >= 0 ? bestVal : 0);
    back[t] = bestPrev;
  }
  // Start the backtrace from the best-scoring frame in the last period.
  let end = frames - 1;
  for (let t = Math.max(0, frames - period); t < frames; t++) if (score[t] > score[end]) end = t;
  const beats: number[] = [];
  for (let t = end; t >= 0; t = back[t]) {
    beats.push((t * HOP + SIZE / 2) / sampleRate);
    if (back[t] < 0) break;
  }
  beats.reverse();

  return { bpm: Math.round(((60 * ENV_RATE) / period) * 10) / 10, beats, energy: energyCurve(samples, sampleRate) };
}

function energyCurve(samples: Float32Array, sampleRate: number): number[] {
  const step = Math.round(sampleRate * ENERGY_STEP);
  const out: number[] = [];
  for (let i = 0; i + step <= samples.length; i += step) {
    let acc = 0;
    for (let k = i; k < i + step; k++) acc += samples[k] * samples[k];
    out.push(Math.sqrt(acc / step));
  }
  const max = Math.max(1e-9, ...out);
  return out.map((v) => Math.round((v / max) * 1000) / 1000);
}
