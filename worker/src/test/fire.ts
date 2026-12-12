/**
 * Render the "Roșu-foc" template from local videos, to judge it by eye:
 *   npx tsx src/test/fire.ts <out.mp4> <video> [more videos...]
 * The first video's sound is the music. Word timings are made up.
 */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { composeMulticam } from "../compose.js";
import { decodePcm } from "../dsp/audio.js";
import { analyzeBeats } from "../dsp/beats.js";
import { blurFill, lumaCurve, probeDuration } from "../ff.js";
import { FIRE_LOOK, buildFireAss, fireStrobe, planFire } from "../templates/fire.js";

const [out, ...videos] = process.argv.slice(2);
if (!out || videos.length === 0) {
  console.error("Usage: npx tsx src/test/fire.ts <out.mp4> <video> [more videos...]");
  process.exit(1);
}
const dir = await mkdtemp(join(tmpdir(), "cc-fire-"));
try {
  const sources = [];
  const paths = new Map<string, string>();
  for (const [i, v] of videos.entries()) {
    const dur = Math.min(await probeDuration(v), 60);
    const proxy = join(dir, `p${i}.mp4`);
    await blurFill(v, 0, dur, proxy, { crf: 25 });
    paths.set(`s${i}`, proxy);
    sources.push({ id: `s${i}`, duration: dur, luma: await lumaCurve(proxy) });
  }
  const bed = paths.get("s0")!;
  const available = sources[0].duration;
  const beats = analyzeBeats(await decodePcm(bed, { duration: available })).beats;
  // Made-up lyric timings in the spirit of the reference: three short phrases, then a return at the end.
  const mk = (list: [string, number][]) => list.map(([w, s]) => ({ w, s, e: s + 0.26 }));
  const total = Math.min(20.3, available);
  const words = [
    ...mk([["vreau", 0.0], ["să", 0.27], ["mă-ntorc", 0.43], ["vreau", 1.07], ["să", 1.4], ["mă-ntorc", 1.57], ["vreau", 2.1], ["să", 2.33], ["acasă.", 2.6]]),
    ...mk([["vreau", total - 1.3], ["să", total - 0.97], ["mă-ntorc", total - 0.8]]),
  ];
  const plan = planFire({ sources, beats, words, available, seed: "test" });
  console.log(`duration ${plan.duration.toFixed(1)}s | intro ends ${plan.introEnd.toFixed(2)}s | fade at ${plan.fadeStart.toFixed(2)}s | ${plan.shots.length} shots`);
  let t = 0;
  for (const s of plan.shots) {
    console.log(`  ${t.toFixed(2).padStart(5)}  ${s.duration.toFixed(2)}s  ${s.sourceId} @${s.seek.toFixed(1)}${s.speed ? ` slow x${s.speed.toFixed(2)}` : ""}${s.pushIn ? " push-in" : ""}`);
    t += s.duration;
  }
  const t0 = Date.now();
  await composeMulticam({
    shots: plan.shots.map((s) => ({ path: paths.get(s.sourceId)!, seek: s.seek, duration: s.duration, speed: s.speed, pushIn: s.pushIn })),
    audio: { path: bed, seek: 0 },
    outPath: out,
    look: FIRE_LOOK,
    fadeOut: { start: plan.fadeStart, duration: 0.5 },
    after: fireStrobe(plan.introEnd),
    padTo: plan.duration,
    ass: buildFireAss(plan.text),
  });
  console.log(`rendered in ${((Date.now() - t0) / 1000).toFixed(1)}s -> ${out}`);
} finally {
  await rm(dir, { recursive: true, force: true });
}
