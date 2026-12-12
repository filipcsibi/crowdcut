/**
 * npm run test:e2e — the worker's whole job flow against a LocalStore (a folder
 * on disk instead of Supabase): organiser ingest, fan uploads, audio sync,
 * consent rules, render queueing, multicam render, credits.
 */
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { copyFile, mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { decodePcm } from "../dsp/audio.js";
import { deserializeIndex, matchQuery } from "../dsp/fingerprint.js";
import { ingestCamera, ingestMaster } from "../event-ingest.js";
import { ffmpeg } from "../ff.js";
import { runJob } from "../index.js";
import { LocalStore } from "../store-local.js";
import type { EventRow } from "../types.js";
import { makeFanVideo, makeOfficialVideo, synthSong, writeWav } from "./synth.js";
import { readFile } from "node:fs/promises";

const SHOW = 75; // long enough for two official chunks
const EVENT = "show";
const CAMPAIGN = "camp";

async function main() {
  const dir = await mkdtemp(join(tmpdir(), "cc-e2e-"));
  const store = new LocalStore(join(dir, "store"));
  const logs: string[] = [];
  let failed = 0;
  const check = (ok: boolean, msg: string) => {
    console.log(`${ok ? "OK  " : "FAIL"} ${msg}`);
    if (!ok) failed++;
  };

  try {
    const song = join(dir, "song.wav");
    await writeWav(song, synthSong(SHOW, 126, 5));
    const otherSong = join(dir, "other.wav");
    await writeWav(otherSong, synthSong(30, 98, 77));

    // ---- Organiser ---------------------------------------------------------
    store.events.set(EVENT, {
      id: EVENT, title: "Test Fest 2026", venue: null, starts_at: null, status: "draft",
      master_audio_path: null, fingerprint_path: null, duration: null, bpm: null,
      beats: [], energy: [], segments: [], moments: [], words: [], auto_approve: true,
    } as EventRow);
    store.campaigns.set(CAMPAIGN, { id: CAMPAIGN, event_id: EVENT, title: "Test Fest 2027", theme: "aftermovie", segment_id: null });

    const official = join(dir, "official.mp4");
    await makeOfficialVideo(song, official, SHOW);
    await ingestMaster(store, EVENT, official, {
      noAi: true,
      segments: [
        { id: "s1", label: "Artist Unu - Prima", start: 0, end: 38 },
        { id: "s2", label: "Artist Doi - A doua", start: 38, end: SHOW },
      ],
    });
    // A second official camera that started rolling 9.5s into the show.
    const side = join(dir, "side.mp4");
    await makeFanVideo({ songWav: song, out: side, offset: 9.5, seconds: 50, label: "SIDE CAM", color: "darkgreen", noise: 0.02, portrait: false });
    await ingestCamera(store, EVENT, side, { camera: "side" });

    const event = await store.getEvent(EVENT);
    check(event.status === "ready" && !!event.fingerprint_path && !!event.master_audio_path, "event is ready after the master ingest");
    check(Math.abs((event.bpm ?? 0) - 126) < 2, `beat grid found (${event.bpm} BPM)`);
    const officialRows = [...store.footage.values()].filter((f) => f.source === "official");
    check(officialRows.filter((f) => f.camera === "main").length === 2, "main camera stored as 2 chunks");
    const sideRow = officialRows.find((f) => f.camera === "side");
    check(!!sideRow && Math.abs(sideRow.t_start! - 9.5) < 0.04, `second camera placed by sound at ${sideRow?.t_start}s (true 9.5s)`);

    // ---- Fans --------------------------------------------------------------
    const people = ["ana", "bogdan", "carla", "dan", "eva", "florin"];
    for (const p of people) store.creators.set(p, { id: p, code: p.toUpperCase().padEnd(6, "X").slice(0, 6), handle: p });

    const newClip = (creator: string, extra: Record<string, unknown> = {}) => {
      const id = randomUUID();
      store.clips.set(id, {
        id, creator_id: creator, campaign_id: CAMPAIGN, template: "drop", format: "simple", look: "mono",
        source_mode: "mix", picks: [], n: 0, status: "uploading", ...extra,
      });
      return id;
    };
    const upload = async (clipId: string, creator: string, opts: { songWav: string; offset: number; seconds: number; consent: boolean; noise: number; portrait?: boolean; color: string }) => {
      const tmp = join(dir, `${randomUUID()}.mp4`);
      await makeFanVideo({ songWav: opts.songWav, out: tmp, offset: opts.offset, seconds: opts.seconds, label: `@${creator}`, color: opts.color, noise: opts.noise, portrait: opts.portrait });
      const sourcePath = `${EVENT}/${randomUUID()}.mp4`;
      const dest = store.file("uploads", sourcePath);
      await mkdir(dirname(dest), { recursive: true });
      await copyFile(tmp, dest);
      await rm(tmp);
      const id = await store.insertFootage({ event_id: EVENT, source: "fan", creator_id: creator, clip_id: clipId, source_path: sourcePath, shared_consent: opts.consent, status: "queued" });
      store.addJob({ kind: "ingest", footage_id: id, clip_id: null });
      return { id, sourcePath, trueOffset: opts.offset };
    };
    const drain = async () => {
      for (let job = await store.claimJob(); job; job = await store.claimJob()) await runJob(store, job, (m) => logs.push(m));
    };

    // Earlier in the night: three fans upload. Dan does NOT agree to share his footage.
    const clipB = newClip("bogdan");
    const fB = await upload(clipB, "bogdan", { songWav: song, offset: 16.48, seconds: 12, consent: true, noise: 0.35, color: "0x8957e5" });
    const clipC = newClip("carla");
    const fC = await upload(clipC, "carla", { songWav: song, offset: 24.21, seconds: 15, consent: true, noise: 0.25, portrait: false, color: "0xbf4b8a" });
    const clipD = newClip("dan");
    const fD = await upload(clipD, "dan", { songWav: song, offset: 22.0, seconds: 14, consent: false, noise: 0.3, color: "0xd29922" });
    await drain();

    for (const [name, f] of [["bogdan", fB], ["carla", fC], ["dan", fD]] as const) {
      const row = await store.getFootage(f.id);
      check(row.status === "synced" && Math.abs(row.t_start! - f.trueOffset) < 0.04, `@${name} synced at ${row.t_start}s (true ${f.trueOffset}s)`);
      check(!existsSync(store.file("uploads", f.sourcePath)), `@${name}: original upload deleted after ingest`);
    }
    check((await store.getFootage(fB.id)).approved === true, "footage with consent is approved for others");
    check((await store.getFootage(fD.id)).approved === false, "footage without consent is NOT approved for others");
    check(store.clips.get(clipD)!.status === "ready", "Dan still gets his own aftermovie");

    // Ana uploads two files: one from this show, one from a different show.
    const clipA = newClip("ana");
    const fA1 = await upload(clipA, "ana", { songWav: song, offset: 20.0, seconds: 14, consent: true, noise: 0.2, color: "0x1f6feb" });
    const fA2 = await upload(clipA, "ana", { songWav: otherSong, offset: 2, seconds: 10, consent: true, noise: 0.2, color: "black" });
    // Eva filmed nothing: she wants a clip from everyone else's footage.
    const clipE = newClip("eva");
    await store.enqueueRender(clipE);
    await store.enqueueRender(clipE);
    // Florin only has a video from another show.
    const clipF = newClip("florin");
    await upload(clipF, "florin", { songWav: otherSong, offset: 5, seconds: 12, consent: true, noise: 0.2, color: "gray" });
    await drain();

    check((await store.getFootage(fA1.id)).status === "synced", "Ana's clip from the show is synced");
    check((await store.getFootage(fA2.id)).status === "unmatched", "Ana's clip from another show is rejected as unmatched");
    check(store.jobs.filter((j) => j.kind === "render" && j.clip_id === clipA).length === 1, "exactly one render queued for Ana despite two ingest jobs");
    check(store.jobs.filter((j) => j.kind === "render" && j.clip_id === clipE).length === 1, "enqueueRender is idempotent");

    const a = store.clips.get(clipA)! as Record<string, any>;
    check(a.status === "ready" && !!a.video_url, "Ana's aftermovie is ready");
    check(a.angle_count >= 3, `Ana's aftermovie is multicam (${a.angle_count} angles)`);
    const srcA = store.sources.get(clipA) ?? [];
    check(a.plan?.shots?.[0]?.angleId === fA1.id, "it opens on Ana's own shot");
    check(!srcA.some((s) => s.creator_id === "dan"), "Dan's unshared footage never appears in Ana's aftermovie");
    check(srcA.some((s) => s.creator_id && s.creator_id !== "ana"), `other fans are credited (${srcA.filter((s) => s.creator_id && s.creator_id !== "ana").map((s) => s.creator_id).join(", ")})`);
    check(srcA.some((s) => s.creator_id === null), "official cameras are in the mix");
    check(srcA.filter((s) => s.creator_id && s.creator_id !== "ana").every((s) => store.recomputed.includes(s.creator_id!)), "contributors' points are recomputed");
    check(typeof a.caption === "string" && a.caption.endsWith("#ad"), `caption carries #ad ("${a.caption}")`);
    const captions = [...store.clips.values()].map((c) => String((c as Record<string, unknown>).caption ?? ""));
    check(captions.every((c) => !/link/i.test(c)), "with ticket links off, no caption mentions a link");
    check(a.hook_text.split(" ").length <= 7, `hook is at most 7 words ("${a.hook_text}")`);
    check(a.crowd_count === 3, `counts the other fans who filmed the same seconds, shared or not (${a.crowd_count})`);
    check(a.segment_label === "Artist Unu - Prima", `part of the show labelled from the setlist (${a.segment_label})`);

    // The rendered file's sound must be exactly the planned part of the show.
    const rendered = store.file("clips", `renders/${clipA}.mp4`);
    const index = deserializeIndex(await readFile(store.file("footage", event.fingerprint_path!)));
    const back = matchQuery(index, await decodePcm(rendered));
    check(back !== null && Math.abs(back.offset - a.plan.start) < 0.03, `render soundtrack sits at ${back?.offset.toFixed(3)}s (planned ${a.plan.start.toFixed(3)}s)`);

    const e = store.clips.get(clipE)! as Record<string, any>;
    check(e.status === "ready" && e.solo === false, "Eva (no footage) gets an aftermovie from the crowd + official cameras");
    check(!(store.sources.get(clipE) ?? []).some((s) => s.creator_id === "dan"), "Dan's footage is not in Eva's either");

    const f = store.clips.get(clipF)! as Record<string, any>;
    check(f.status === "ready" && f.solo === true && f.angle_count === 1, "Florin (only unmatched footage) gets a solo clip instead of an error");

    // ---- Source modes --------------------------------------------------------
    // Gallery only, with two clips picked by hand: both must appear, nothing of Ana's.
    store.creators.set("gina", { id: "gina", code: "GINAXX", handle: "gina" });
    const clipG = newClip("gina", { source_mode: "gallery", picks: [fB.id, fC.id] });
    await store.enqueueRender(clipG);
    // Own only, two clips from another show (neither can be placed): a montage of just those two.
    store.creators.set("horia", { id: "horia", code: "HORIAX", handle: "horia" });
    const clipH = newClip("horia", { source_mode: "own" });
    const fH1 = await upload(clipH, "horia", { songWav: otherSong, offset: 1, seconds: 9, consent: false, noise: 0.2, color: "teal" });
    const fH2 = await upload(clipH, "horia", { songWav: otherSong, offset: 14, seconds: 10, consent: false, noise: 0.2, color: "olive" });
    await drain();

    // The fire template, from the gallery: a 3-act montage over the master recording.
    store.creators.set("ion", { id: "ion", code: "IONXXX", handle: "ion" });
    const clipI = newClip("ion", { look: "fire", format: "fire", source_mode: "gallery" });
    await store.enqueueRender(clipI);
    await drain();
    const fireClip = store.clips.get(clipI)! as Record<string, any>;
    check(fireClip.status === "ready", `fire template clip is ready${fireClip.error ? `: ${fireClip.error}` : ""}`);
    const fireFile = store.file("clips", `renders/${clipI}.mp4`);
    const fireLen = await (await import("../ff.js")).probeDuration(fireFile);
    check(fireLen > 15 && fireLen < 20.6, `fire clip runs ${fireLen.toFixed(1)}s (three acts, up to 20.3s)`);

    const g = store.clips.get(clipG)! as Record<string, any>;
    const srcG = (store.sources.get(clipG) ?? []).map((s) => s.footage_id);
    check(g.status === "ready", `gallery-only clip is ready${g.error ? `: ${g.error}` : ""}`);
    check(srcG.includes(fB.id) && srcG.includes(fC.id), "both hand-picked gallery clips are in the edit");
    check(srcG.every((id) => id === fB.id || id === fC.id), "and nothing else is");

    const h = store.clips.get(clipH)! as Record<string, any>;
    const srcH = (store.sources.get(clipH) ?? []).map((s) => s.footage_id);
    check(h.status === "ready", `own-only clip from unplaced footage is ready${h.error ? `: ${h.error}` : ""}`);
    check(srcH.length === 2 && srcH.includes(fH1.id) && srcH.includes(fH2.id), `it cuts between both of the fan's clips (${srcH.length})`);
    check(h.angle_count === 2 && h.solo === false, "counted as two angles, not a solo clip");

    check(store.jobs.every((j) => j.status === "done"), `all ${store.jobs.length} jobs finished cleanly`);

    if (process.env.OUT_DIR) {
      await mkdir(process.env.OUT_DIR, { recursive: true });
      await ffmpeg(["-y", "-i", rendered, "-c", "copy", join(process.env.OUT_DIR, "e2e-ana.mp4")]);
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
  if (failed) console.log("\n" + logs.join("\n"));
  console.log(failed ? `\n${failed} FAILED` : "\nall passed");
  process.exit(failed ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
