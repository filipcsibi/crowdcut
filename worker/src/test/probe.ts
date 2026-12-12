/** Calibration probe: how far apart are true matches and a same-tempo look-alike? */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { decodePcm } from "../dsp/audio.js";
import { buildIndex, matchQuery } from "../dsp/fingerprint.js";
import { makeFanVideo, synthSong, writeWav } from "./synth.js";

const dir = await mkdtemp(join(tmpdir(), "cc-probe-"));
const song = join(dir, "set.wav");
const parts = [0, 1, 2].map((i) => synthSong(300, 118 + i * 4, 100 + i));
const all = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
let at = 0;
for (const p of parts) { all.set(p, at); at += p.length; }
await writeWav(song, all);
// A DIFFERENT song at the SAME tempo as the first part: same drums, other notes.
const impostor = join(dir, "impostor.wav");
await writeWav(impostor, synthSong(60, 118, 999));
const index = buildIndex(await decodePcm(song));
let worstTrue = 99, bestFalse = 0;
for (const [i, c] of [
  { src: song, offset: 47.3, seconds: 12, noise: 0.3 }, { src: song, offset: 312.84, seconds: 8, noise: 0.5 },
  { src: song, offset: 203.5, seconds: 6, noise: 0.5 }, { src: song, offset: 777.0, seconds: 10, noise: 0.6 },
  { src: song, offset: 120.2, seconds: 8, noise: 0.7 }, { src: song, offset: 640.6, seconds: 5, noise: 0.4 },
  { src: impostor, offset: 5, seconds: 12, noise: 0.3 }, { src: impostor, offset: 30, seconds: 20, noise: 0.1 },
].entries()) {
  const out = join(dir, `f${i}.mp4`);
  await makeFanVideo({ songWav: c.src, out, offset: c.offset, seconds: c.seconds, label: "f", color: "navy", noise: c.noise });
  const m = matchQuery(index, await decodePcm(out));
  const real = c.src === song;
  const right = real && m && Math.abs(m.offset - c.offset) < 0.05;
  console.log(`${real ? "true    " : "IMPOSTOR"} ${c.seconds}s n=${c.noise} votes=${m?.votes}/${m?.runnerUp} conf=${m?.confidence.toFixed(2)} ${real ? (right ? "right" : "WRONG OFFSET") : ""}`);
  if (real) worstTrue = Math.min(worstTrue, m?.confidence ?? 0); else bestFalse = Math.max(bestFalse, m?.confidence ?? 0);
}
console.log(`lowest true confidence ${worstTrue.toFixed(2)} | highest impostor confidence ${bestFalse.toFixed(2)}`);
await rm(dir, { recursive: true, force: true });
