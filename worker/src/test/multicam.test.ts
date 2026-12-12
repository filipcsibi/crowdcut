/**
 * npm run test:multicam — the whole offline pipeline on a synthetic show:
 * official camera + four phones -> audio sync -> proxies -> edit plan -> multicam render.
 * Then it checks the render: is its soundtrack exactly the planned part of the show?
 */
import { copyFile, mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildAss } from "../ass.js";
import { composeMulticam } from "../compose.js";
import { decodePcm } from "../dsp/audio.js";
import { analyzeBeats } from "../dsp/beats.js";
import { MATCH_THRESHOLD, buildIndex, matchQuery } from "../dsp/fingerprint.js";
import { blurFill, ffmpeg, probeDuration } from "../ff.js";
import { type Angle, planEdit } from "../plan.js";
import { makeFanVideo, makeOfficialVideo, synthSong, writeWav } from "./synth.js";

const SHOW = 60;
const BPM = 124;
const FANS = [
  { id: "ana", handle: "ana", offset: 20.0, seconds: 14, color: "0x1f6feb", noise: 0.2, portrait: true },
  { id: "bogdan", handle: "bogdan", offset: 16.48, seconds: 12, color: "0x8957e5", noise: 0.35, portrait: true },
  { id: "carla", handle: "carla", offset: 24.21, seconds: 15, color: "0xbf4b8a", noise: 0.25, portrait: false },
  { id: "dan", handle: "dan", offset: 30.02, seconds: 8, color: "0xd29922", noise: 0.5, portrait: true },
];

async function main() {
  const dir = await mkdtemp(join(tmpdir(), "cc-multicam-"));
  const keep = process.env.OUT_DIR;
  let failed = 0;
  const check = (ok: boolean, msg: string) => {
    console.log(`${ok ? "OK  " : "FAIL"} ${msg}`);
    if (!ok) failed++;
  };
  try {
    const song = join(dir, "song.wav");
    await writeWav(song, synthSong(SHOW, BPM, 21));
    const official = join(dir, "official.mp4");
    await makeOfficialVideo(song, official, SHOW);

    // Organiser side: master audio, fingerprint, beats, official proxy.
    const master = join(dir, "master.m4a");
    await ffmpeg(["-y", "-i", official, "-vn", "-c:a", "aac", "-b:a", "160k", master]);
    const pcm = await decodePcm(master);
    const index = buildIndex(pcm);
    const beats = analyzeBeats(pcm);
    const officialProxy = join(dir, "official_proxy.mp4");
    await blurFill(official, 0, SHOW, officialProxy, { crf: 28 });

    const angles: Angle[] = [{ id: "off#0", creatorId: null, handle: null, source: "official", start: 0, end: SHOW, quality: 0.6 }];
    const paths = new Map<string, string>([["off#0", officialProxy]]);

    // Fan side: each phone clip is placed on the show timeline by its sound alone.
    for (const f of FANS) {
      const src = join(dir, `${f.id}.mp4`);
      await makeFanVideo({ songWav: song, out: src, offset: f.offset, seconds: f.seconds, label: `@${f.handle}`, color: f.color, noise: f.noise, portrait: f.portrait });
      const m = matchQuery(index, await decodePcm(src));
      const ok = m !== null && m.confidence >= MATCH_THRESHOLD && Math.abs(m.offset - f.offset) < 0.04;
      check(ok, `sync @${f.handle}: true ${f.offset.toFixed(2)}s, found ${m?.offset.toFixed(3)}s, confidence ${m?.confidence.toFixed(2)}`);
      if (!m) continue;
      const proxy = join(dir, `${f.id}_proxy.mp4`);
      const dur = await probeDuration(src);
      await blurFill(src, 0, dur, proxy, { crf: 28 });
      angles.push({ id: f.id, creatorId: f.id, handle: f.handle, source: "fan", start: m.offset, end: m.offset + dur, quality: 0.5 });
      paths.set(f.id, proxy);
    }

    const timeline = { duration: SHOW, beats: beats.beats, energy: beats.energy };
    const plan = planEdit({ timeline, angles, fanId: "ana", seed: "ana:test:0", n: 0, targetSeconds: 16 });
    if (!plan) throw new Error("planner returned nothing");
    console.log(`\nplan: ${plan.start.toFixed(2)}s -> ${plan.end.toFixed(2)}s, ${plan.shots.length} shots, ${plan.angleCount} angles, ${plan.bpm} BPM`);
    for (const s of plan.shots) console.log(`  ${s.from.toFixed(2)}-${s.to.toFixed(2)} (${(s.to - s.from).toFixed(2)}s) ${s.angleId}`);
    console.log(`  own footage on screen: ${plan.ownSeconds}s | credits: ${plan.contributors.map((c) => `@${c.handle} ${c.seconds.toFixed(1)}s`).join(", ")}\n`);

    check(plan.shots[0].angleId === "ana", "opens on the fan's own shot");
    check(plan.angleCount >= 3, `uses several cameras (${plan.angleCount})`);
    check(plan.ownSeconds / (plan.end - plan.start) >= 0.25, "the fan's own footage is on screen for a good share of it");
    check(plan.shots.every((s, i) => i === 0 || Math.abs(s.from - plan.shots[i - 1].to) < 1e-6), "shots are contiguous");
    const byId = new Map(angles.map((a) => [a.id, a]));
    check(plan.shots.every((s) => byId.get(s.angleId)!.start <= s.from + 1e-6 && byId.get(s.angleId)!.end >= s.to - 1e-6), "every shot is inside its camera's footage");
    const onBeat = plan.shots.slice(1).filter((s) => beats.beats.some((b) => Math.abs(b - s.from) < 0.02)).length;
    check(onBeat >= plan.shots.length - 2, `cuts land on beats (${onBeat}/${plan.shots.length - 1})`);

    // A second aftermovie for the same fan must not be the same edit.
    const plan2 = planEdit({ timeline, angles, fanId: "ana", seed: "ana:test:1", n: 1, targetSeconds: 16 });
    check(plan2 !== null && JSON.stringify(plan2.shots) !== JSON.stringify(plan.shots), "second aftermovie differs from the first");

    const duration = plan.end - plan.start;
    const ass = buildAss({
      template: "drop",
      hookText: "Momentul meu din 4 unghiuri",
      endTitle: "Cod: ANA123",
      endSub: "Link în bio",
      duration,
      words: [],
      credits: plan.shots.map((s) => {
        const a = byId.get(s.angleId)!;
        return { start: s.from - plan.start, end: s.to - plan.start, text: a.source === "official" ? "OFICIAL" : a.creatorId === "ana" ? "TU" : `@${a.handle}` };
      }),
    });
    const out = join(dir, "aftermovie.mp4");
    const t0 = Date.now();
    await composeMulticam({
      shots: plan.shots.map((s) => ({ path: paths.get(s.angleId)!, seek: s.from - byId.get(s.angleId)!.start, duration: s.to - s.from })),
      audio: { path: master, seek: plan.start },
      ass,
      outPath: out,
    });
    console.log(`render: ${((Date.now() - t0) / 1000).toFixed(1)}s for ${duration.toFixed(1)}s of video`);

    const outDur = await probeDuration(out);
    check(Math.abs(outDur - duration) < 0.15, `output length ${outDur.toFixed(2)}s matches the plan ${duration.toFixed(2)}s`);
    const back = matchQuery(index, await decodePcm(out));
    check(back !== null && Math.abs(back.offset - plan.start) < 0.03, `soundtrack sits at ${back?.offset.toFixed(3)}s of the show (planned ${plan.start.toFixed(3)}s)`);

    if (keep) {
      await mkdir(keep, { recursive: true });
      await copyFile(out, join(keep, "aftermovie.mp4"));
      console.log(`kept ${join(keep, "aftermovie.mp4")}`);
      console.log(`PLAN ${JSON.stringify({ start: plan.start, shots: plan.shots })}`);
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
