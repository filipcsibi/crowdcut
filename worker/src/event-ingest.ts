/**
 * Organiser side. Turns the official recording into everything fans' footage
 * is matched against: master audio, fingerprint, beat grid, loudness curve,
 * highlights, and the official cameras as 720x1280 proxies.
 */
import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { decodePcm } from "./dsp/audio.js";
import { analyzeBeats } from "./dsp/beats.js";
import { MATCH_THRESHOLD, buildIndex, deserializeIndex, matchQuery, serializeIndex, type FingerprintIndex } from "./dsp/fingerprint.js";
import { applyCorrectedLyrics, pickMoments, transcribe } from "./event-ai.js";
import { blurFill, ffmpeg, grabFrame, hasVideoStream, probeDuration } from "./ff.js";
import type { Store } from "./store.js";
import type { EventRow, Moment, Segment, Word } from "./types.js";
import { readFile } from "node:fs/promises";

/** Official cameras are cut into chunks so one aftermovie only downloads what it needs. */
export const CHUNK_SECONDS = 60;
const CHUNK_OVERLAP = 2;

type Log = (message: string) => void;

const indexCache = new Map<string, FingerprintIndex>();

export async function loadIndex(store: Store, event: EventRow): Promise<FingerprintIndex | null> {
  if (!event.fingerprint_path) return null;
  let index = indexCache.get(event.fingerprint_path);
  if (!index) {
    index = deserializeIndex(await readFile(await store.download("footage", event.fingerprint_path)));
    indexCache.set(event.fingerprint_path, index);
  }
  return index;
}

/**
 * The master recording defines the show's timeline: second 0 of this file is
 * second 0 of the event. It can be a video (also used as the main camera) or
 * audio only (a soundboard recording).
 */
export async function ingestMaster(
  store: Store,
  eventId: string,
  file: string,
  opts: { noAi?: boolean; correctedLyrics?: string; segments?: Segment[]; startsAt?: string; camera?: string; log?: Log } = {},
) {
  const log = opts.log ?? (() => {});
  const stamp = Date.now().toString(36);
  const dir = await mkdtemp(join(tmpdir(), "crowdcut-master-"));
  await store.updateEvent(eventId, { status: "processing", error: null });
  try {
    const duration = await probeDuration(file);
    log(`master: ${duration.toFixed(1)}s`);

    const audio = join(dir, "master.m4a");
    await ffmpeg(["-y", "-i", file, "-vn", "-ac", "2", "-ar", "44100", "-c:a", "aac", "-b:a", "128k", audio]);
    const audioPath = `events/${eventId}/master-${stamp}.m4a`;
    await store.upload("footage", audioPath, audio, "audio/mp4");

    const pcm = await decodePcm(audio);
    const index = buildIndex(pcm);
    const fp = join(dir, "fingerprint.bin");
    await writeFile(fp, serializeIndex(index));
    const fpPath = `events/${eventId}/fingerprint-${stamp}.bin`;
    await store.upload("footage", fpPath, fp, "application/octet-stream");
    log(`fingerprint: ${index.hashes.length} hashes`);

    const beats = analyzeBeats(pcm);
    log(`beats: ${beats.bpm} BPM, ${beats.beats.length} beats`);

    const video = await hasVideoStream(file);
    let words: Word[] = [];
    let moments: Moment[] = [];
    if (!opts.noAi) {
      words = await transcribe(audio, log);
      if (opts.correctedLyrics) words = applyCorrectedLyrics(words, opts.correctedLyrics, log);
      log(`transcript: ${words.length} words`);
      if (video && process.env.ANTHROPIC_API_KEY) {
        await ffmpeg(["-y", "-i", file, "-vf", "fps=1/2,scale=512:-2", "-q:v", "5", join(dir, "f_%05d.jpg")]);
        const all = (await readdir(dir)).filter((f) => f.startsWith("f_")).sort();
        const step = Math.max(1, Math.ceil(all.length / 20));
        // fps=1/2 emits frame k at roughly t = 2k + 1 seconds.
        const frames = all
          .filter((_, i) => i % step === 0)
          .map((f) => ({ t: (Number(f.slice(2, 7)) - 1) * 2 + 1, path: join(dir, f) }));
        moments = await pickMoments(frames, words, duration);
        log(`highlights: ${moments.length}`);
      } else {
        log("No ANTHROPIC_API_KEY or no video: skipping highlights, the planner uses loudness instead.");
      }
    }

    const patch: Record<string, unknown> = {
      status: "ready",
      master_audio_path: audioPath,
      fingerprint_path: fpPath,
      duration,
      bpm: beats.bpm,
      beats: beats.beats.map((b) => +b.toFixed(3)),
      energy: beats.energy,
      words,
      moments,
    };
    if (opts.segments) patch.segments = opts.segments;
    if (opts.startsAt) patch.starts_at = opts.startsAt;

    if (video) {
      const cover = join(dir, "cover.jpg");
      const best = [...moments].sort((a, b) => b.hook_potential - a.hook_potential)[0];
      const loudest = beats.energy.indexOf(Math.max(...beats.energy)) * 0.5;
      await grabFrame(file, best ? (best.start + best.end) / 2 : Math.min(duration - 0.5, loudest), cover, 1080);
      patch.cover_url = await store.upload("clips", `covers/${eventId}-${stamp}.jpg`, cover, "image/jpeg");
    }
    await store.updateEvent(eventId, patch);

    if (video) await ingestCamera(store, eventId, file, { camera: opts.camera ?? "main", offset: 0, log });
  } catch (e) {
    await store.updateEvent(eventId, { status: "failed", error: (e as Error).message.slice(0, 500) });
    throw e;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/**
 * One official camera. Unless `offset` is given, it is placed on the timeline
 * by its sound, exactly like a fan's clip.
 */
export async function ingestCamera(
  store: Store,
  eventId: string,
  file: string,
  opts: { camera: string; offset?: number; log?: Log },
) {
  const log = opts.log ?? (() => {});
  const stamp = Date.now().toString(36);
  const duration = await probeDuration(file);

  let offset = opts.offset;
  if (offset === undefined) {
    const event = await store.getEvent(eventId);
    const index = await loadIndex(store, event);
    if (!index) throw new Error("Ingest the master recording first (--master).");
    const m = matchQuery(index, await decodePcm(file, { duration: Math.min(duration, 600) }));
    if (!m || m.confidence < MATCH_THRESHOLD) {
      throw new Error(`Camera "${opts.camera}" does not match the master audio (confidence ${m?.confidence.toFixed(2) ?? 0}).`);
    }
    offset = m.offset;
    log(`camera ${opts.camera}: starts at ${offset.toFixed(2)}s of the show (confidence ${m.confidence.toFixed(2)})`);
  }

  await store.deleteCameraFootage(eventId, opts.camera); // re-running replaces the camera
  const dir = await mkdtemp(join(tmpdir(), "crowdcut-camera-"));
  try {
    let chunks = 0;
    for (let start = 0; start < duration - 1; start += CHUNK_SECONDS) {
      const length = Math.min(CHUNK_SECONDS + CHUNK_OVERLAP, duration - start);
      const out = join(dir, `chunk_${chunks}.mp4`);
      await blurFill(file, start, length, out, { crf: 26 });
      const proxyPath = `official/${eventId}/${opts.camera}-${stamp}/${chunks}.mp4`;
      await store.upload("footage", proxyPath, out, "video/mp4");
      await store.insertFootage({
        event_id: eventId,
        source: "official",
        camera: opts.camera,
        proxy_path: proxyPath,
        duration: await probeDuration(out),
        t_start: +(offset + start).toFixed(3),
        confidence: 1,
        status: "synced",
        approved: true,
        shared_consent: true,
        quality: 0.65,
      });
      await rm(out, { force: true });
      chunks++;
    }
    log(`camera ${opts.camera}: ${chunks} chunk(s) uploaded`);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
