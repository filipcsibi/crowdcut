/** npm run test:sync — does a noisy phone recording land on the right second of the show? */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { decodePcm } from "../dsp/audio.js";
import { analyzeBeats } from "../dsp/beats.js";
import { buildIndex, deserializeIndex, matchQuery, serializeIndex } from "../dsp/fingerprint.js";
import { makeFanVideo, synthSong, writeWav } from "./synth.js";

const SHOW_SECONDS = 180;
const BPM = 128;

async function main() {
  const dir = await mkdtemp(join(tmpdir(), "cc-sync-"));
  let failed = 0;
  try {
    const song = join(dir, "song.wav");
    await writeWav(song, synthSong(SHOW_SECONDS, BPM));
    const other = join(dir, "other.wav");
    await writeWav(other, synthSong(30, 100, 99));

    let t = Date.now();
    const master = await decodePcm(song);
    const index = deserializeIndex(serializeIndex(buildIndex(master)));
    console.log(`index: ${index.hashes.length} hashes for ${SHOW_SECONDS}s in ${Date.now() - t}ms`);

    t = Date.now();
    const beats = analyzeBeats(master);
    const beatOk = Math.abs(beats.bpm - BPM) < 2 || Math.abs(beats.bpm * 2 - BPM) < 2 || Math.abs(beats.bpm / 2 - BPM) < 2;
    console.log(`beats: ${beats.bpm} BPM (true ${BPM}), ${beats.beats.length} beats in ${Date.now() - t}ms ${beatOk ? "OK" : "FAIL"}`);
    if (!beatOk) failed++;
    // Beats should sit on the kick grid (multiples of 60/BPM).
    const period = 60 / BPM;
    const errs = beats.beats.slice(8, -8).map((b) => {
      const r = b % period;
      return Math.min(r, period - r);
    });
    const meanErr = errs.reduce((a, b) => a + b, 0) / errs.length;
    console.log(`beat grid error: mean ${(meanErr * 1000).toFixed(0)}ms ${meanErr < 0.05 ? "OK" : "FAIL"}`);
    if (meanErr >= 0.05) failed++;

    const cases = [
      { label: "clean-ish", offset: 12.34, seconds: 20, noise: 0.05 },
      { label: "loud crowd", offset: 61.5, seconds: 15, noise: 0.35 },
      { label: "very loud crowd", offset: 97.127, seconds: 12, noise: 0.7 },
      { label: "short clip", offset: 140.9, seconds: 6, noise: 0.25 },
      { label: "near the end", offset: 165.0, seconds: 14, noise: 0.3 },
    ];
    for (const c of cases) {
      const out = join(dir, `${c.label.replace(/\W/g, "_")}.mp4`);
      await makeFanVideo({ songWav: song, out, offset: c.offset, seconds: c.seconds, label: c.label, color: "navy", noise: c.noise });
      const t1 = Date.now();
      const m = matchQuery(index, await decodePcm(out));
      const err = m ? Math.abs(m.offset - c.offset) : Infinity;
      const ok = m !== null && err < 0.05 && m.confidence >= 0.5;
      if (!ok) failed++;
      console.log(
        `${c.label.padEnd(16)} true=${c.offset.toFixed(3)} got=${m?.offset.toFixed(3) ?? "none"} err=${(err * 1000).toFixed(0)}ms ` +
          `votes=${m?.votes}/${m?.runnerUp} conf=${m?.confidence.toFixed(2)} ${Date.now() - t1}ms ${ok ? "OK" : "FAIL"}`,
      );
    }

    // A recording from a different show must NOT match.
    const stranger = join(dir, "stranger.mp4");
    await makeFanVideo({ songWav: other, out: stranger, offset: 3, seconds: 15, label: "other show", color: "maroon", noise: 0.2 });
    const m = matchQuery(index, await decodePcm(stranger));
    const rejected = !m || m.confidence < 0.5;
    if (!rejected) failed++;
    // The same bars played twice (DJ set): only the capture-time window can pick the right one.
    const first = master.subarray(0, 40 * 8000);
    const twice = new Float32Array(first.length * 2);
    twice.set(first, 0);
    twice.set(first, first.length);
    const loopIndex = buildIndex(twice);
    const loopClip = await decodePcm(join(dir, "clean_ish.mp4")); // starts at 12.34
    const blind = matchQuery(loopIndex, loopClip);
    const hinted = matchQuery(loopIndex, loopClip, 8000, [40, 80]);
    const hintOk = hinted !== null && Math.abs(hinted.offset - 52.34) < 0.05 && hinted.confidence >= 0.5;
    if (!hintOk) failed++;
    console.log(
      `repeated bars    blind conf=${blind?.confidence.toFixed(2)} (ambiguous, as expected) | with time window got=${hinted?.offset.toFixed(3)} conf=${hinted?.confidence.toFixed(2)} ${hintOk ? "OK" : "FAIL"}`,
    );

    console.log(`other show       votes=${m?.votes}/${m?.runnerUp} conf=${m?.confidence.toFixed(2)} ${rejected ? "OK (rejected)" : "FAIL (false match)"}`);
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
