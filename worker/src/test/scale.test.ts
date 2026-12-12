/** npm run test:scale — a 30 minute show: how long do indexing and matching take, and do matches stay unambiguous? */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { decodePcm } from "../dsp/audio.js";
import { analyzeBeats } from "../dsp/beats.js";
import { MATCH_THRESHOLD, buildIndex, matchQuery, serializeIndex } from "../dsp/fingerprint.js";
import { makeFanVideo, synthSong, writeWav } from "./synth.js";

const MINUTES = 30;

async function main() {
  const dir = await mkdtemp(join(tmpdir(), "cc-scale-"));
  let failed = 0;
  try {
    // Six different five-minute "songs" back to back, like a set.
    const song = join(dir, "set.wav");
    const parts = Array.from({ length: MINUTES / 5 }, (_, i) => synthSong(300, 118 + i * 4, 100 + i));
    const all = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
    let at = 0;
    for (const p of parts) {
      all.set(p, at);
      at += p.length;
    }
    await writeWav(song, all);

    let t = Date.now();
    const pcm = await decodePcm(song);
    const decodeMs = Date.now() - t;
    t = Date.now();
    const index = buildIndex(pcm);
    const indexMs = Date.now() - t;
    t = Date.now();
    const beats = analyzeBeats(pcm);
    const beatsMs = Date.now() - t;
    const bytes = serializeIndex(index).length;
    console.log(
      `${MINUTES} min show: decode ${decodeMs}ms, fingerprint ${indexMs}ms (${index.hashes.length} hashes, ${(bytes / 1e6).toFixed(1)} MB), ` +
        `beats ${beatsMs}ms (${beats.beats.length} beats), heap ${(process.memoryUsage().heapUsed / 1e6).toFixed(0)} MB`,
    );

    for (const c of [
      { offset: 47.3, seconds: 12, noise: 0.3 },
      { offset: 612.84, seconds: 8, noise: 0.5 },
      { offset: 1203.5, seconds: 20, noise: 0.4 },
      { offset: 1777.0, seconds: 10, noise: 0.6 },
    ]) {
      const out = join(dir, `fan_${Math.round(c.offset)}.mp4`);
      await makeFanVideo({ songWav: song, out, offset: c.offset, seconds: c.seconds, label: "fan", color: "navy", noise: c.noise });
      const q = await decodePcm(out);
      const t1 = Date.now();
      const m = matchQuery(index, q);
      const ok = m !== null && Math.abs(m.offset - c.offset) < 0.05 && m.confidence >= MATCH_THRESHOLD;
      if (!ok) failed++;
      console.log(
        `${ok ? "OK  " : "FAIL"} clip at ${c.offset}s (${c.seconds}s, noise ${c.noise}): found ${m?.offset.toFixed(3)}s, ` +
          `votes ${m?.votes}/${m?.runnerUp}, confidence ${m?.confidence.toFixed(2)}, match ${Date.now() - t1}ms`,
      );
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
  console.log(failed ? `\n${failed} FAILED` : "\nall passed");
  process.exit(failed ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
