/** The two jobs the worker runs. All I/O goes through the Store. */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildAss } from "./ass.js";
import { type ComposeShot, composeMulticam } from "./compose.js";
import { decodePcm } from "./dsp/audio.js";
import { analyzeBeats } from "./dsp/beats.js";
import { MATCH_THRESHOLD, matchQuery } from "./dsp/fingerprint.js";
import { TICKET_LINKS, SOUND_SYNC } from "./env.js";
import { transcribe } from "./event-ai.js";
import { loadIndex } from "./event-ingest.js";
import { blurFill, ffmpeg, grabFrame, lumaCurve, probeCreationTime, probeDuration } from "./ff.js";
import { lookFilter } from "./looks.js";
import { planMontage } from "./montage.js";
import { FIRE_LOOK, FIRE_MIN_CLIPS, FIRE_SECONDS, FIRE_TOO_FEW, buildFireAss, fireStrobe, planFire } from "./templates/fire.js";
import { type Angle, type EditPlan, planEdit } from "./plan.js";
import { variation } from "./seed.js";
import type { Store } from "./store.js";
import { writeText } from "./text.js";
import type { FootageRow, Word } from "./types.js";
import { reviewShot } from "./vision.js";

/** Longest part of an uploaded clip we keep. */
const MAX_FOOTAGE_SECONDS = 180;
/** The phone clock and the organiser's clock can disagree: search this far around the capture time. */
const CAPTURE_WINDOW_SECONDS = 15 * 60;
const TERMINAL = new Set(["synced", "unmatched", "failed"]);

/**
 * Ingest one uploaded phone clip: find where it sits in the show (by sound),
 * build its 720x1280 proxy, review the shot, then drop the original.
 */
export async function ingestJob(store: Store, footageId: string) {
  const footage = await store.getFootage(footageId);
  const dir = await mkdtemp(join(tmpdir(), "crowdcut-ingest-"));
  try {
    await store.updateFootage(footageId, { status: "processing" });
    if (!footage.source_path) throw new Error("Fișierul nu a ajuns la noi.");
    const event = await store.getEvent(footage.event_id);
    const src = await store.download("uploads", footage.source_path);

    const full = await probeDuration(src);
    if (full < 2) throw new Error("Filmarea e prea scurtă. Are nevoie de cel puțin 2 secunde.");
    const duration = Math.min(full, MAX_FOOTAGE_SECONDS);
    const capturedAt = await probeCreationTime(src);

    // 1. Audio sync.
    let tStart: number | null = null;
    let confidence = 0;
    const index = SOUND_SYNC ? await loadIndex(store, event) : null;
    if (index) {
      const pcm = await decodePcm(src, { duration }).catch(() => new Float32Array(0)); // silent video: no match
      let match = null;
      if (pcm.length && event.starts_at && capturedAt) {
        const expected = (capturedAt.getTime() - new Date(event.starts_at).getTime()) / 1000;
        match = matchQuery(index, pcm, 8000, [expected - CAPTURE_WINDOW_SECONDS, expected + CAPTURE_WINDOW_SECONDS]);
      }
      if (pcm.length && (!match || match.confidence < MATCH_THRESHOLD)) match = matchQuery(index, pcm);
      if (match) {
        confidence = match.confidence;
        if (match.confidence >= MATCH_THRESHOLD) tStart = +match.offset.toFixed(3);
      }
    }

    // 2. Proxy, thumbnail, AI shot review.
    const proxy = join(dir, "proxy.mp4");
    await blurFill(src, 0, duration, proxy, { crf: 24 });
    const proxyPath = `fans/${footage.event_id}/${footageId}.mp4`;
    await store.upload("footage", proxyPath, proxy, "video/mp4");

    const frames = [0.15, 0.5, 0.85].map((p, i) => ({ at: duration * p, path: join(dir, `frame_${i}.jpg`) }));
    for (const f of frames) await grabFrame(proxy, f.at, f.path, 360);
    const thumbUrl = await store.upload("clips", `thumbs/${footageId}.jpg`, frames[1].path, "image/jpeg");
    const review = await reviewShot(frames.map((f) => f.path));

    const synced = tStart !== null;
    await store.updateFootage(footageId, {
      status: synced ? "synced" : "unmatched",
      t_start: tStart,
      confidence: +confidence.toFixed(3),
      duration: +duration.toFixed(3),
      captured_at: capturedAt?.toISOString() ?? null,
      proxy_path: proxyPath,
      thumb_url: thumbUrl,
      quality: review?.quality ?? 0.5,
      tags: review?.tags ?? null,
      // Other fans' aftermovies may use it only with the fan's consent, and never
      // a clip the review found unusable. The organiser can still override.
      // Placed in the show or not: an unplaced clip can still be a cutaway in someone's edit.
      approved: footage.shared_consent && event.auto_approve && (review?.quality ?? 0.5) >= 0.2,
      error: null,
    });
    // The original is no longer needed: do not keep people's raw videos around.
    await store.remove("uploads", [footage.source_path]);
  } catch (e) {
    await store.updateFootage(footageId, { status: "failed", error: (e as Error).message.slice(0, 300) });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }

  // Last file of the upload done? Then the aftermovie can be cut.
  if (footage.clip_id) {
    const siblings = await store.listClipFootage(footage.clip_id);
    if (siblings.every((f) => TERMINAL.has(f.status))) {
      await store.updateClip(footage.clip_id, { status: "queued" });
      await store.enqueueRender(footage.clip_id);
    }
  }
}

export type RenderLog = { clipId: string; angles: number; shots: number; solo: boolean; text: string; seconds: number };

/** Cut one fan's aftermovie. */
export async function renderJob(store: Store, clipId: string): Promise<RenderLog> {
  const t0 = Date.now();
  const clip = await store.getClip(clipId);
  const campaign = await store.getCampaign(clip.campaign_id);
  const event = await store.getEvent(campaign.event_id);
  const fanId = clip.creator_id;
  const v = variation(fanId, clip.campaign_id, clip.n);

  // 1. Aleg momentul
  await store.updateClip(clipId, { status: "picking", error: null });
  const all = (await store.listEventFootage(event.id)).filter((f) => f.proxy_path && (f.duration ?? 0) >= 1);
  const mine = all.filter((f) => f.creator_id === fanId);
  // Other people's footage only once they agreed to share it; official cameras always.
  const shared = all.filter((f) => f.creator_id !== fanId && (f.source === "official" || f.approved));
  const picked = clip.picks?.length ? shared.filter((f) => clip.picks.includes(f.id)) : [];
  const mode = clip.source_mode ?? "mix";

  const uploaded = await store.listClipFootage(clipId);
  // Sound sync is for edits made of several clips. A single clip is cut on its own,
  // with its own sound: there is nothing to line it up with.
  const single = mine.length + picked.length === 1;
  const sync = SOUND_SYNC && !single;
  const ownInShow = sync && mine.some((f) => f.t_start !== null);
  // A fan who uploaded footage expects to see it. If none of it could be placed in the
  // show and they picked nothing from the gallery, the edit is made from their clips alone.
  const ownOnly =
    mode === "own" ||
    (mode === "mix" && uploaded.length > 0 && !ownInShow && picked.length === 0) ||
    (single && mine.length === 1 && mode !== "gallery");

  let pool: FootageRow[];
  if (ownOnly) pool = mine;
  else if (mode === "gallery") pool = picked.length ? picked : shared;
  else pool = [...mine, ...(picked.length ? picked : shared)];
  if (pool.length === 0) {
    throw new Error(
      mode === "gallery"
        ? "Galeria e goală deocamdată. Urcă o filmare de-a ta."
        : mode === "own"
          ? "N-am primit nicio filmare de la tine. Urcă una sau alege din galerie."
          : "Evenimentul nu are încă filmări din care să tai. Urcă o filmare de-a ta.",
    );
  }

  // Campaigns about one artist only see that part of the show.
  const segment = campaign.segment_id ? event.segments.find((s) => s.id === campaign.segment_id) : undefined;
  const range: [number, number] = segment ? [segment.start, segment.end] : [0, event.duration ?? Infinity];

  const byAngle = new Map<string, FootageRow>();
  const angles: Angle[] = [];
  for (const f of pool) {
    if (!sync || f.t_start === null) continue;
    const start = Math.max(range[0], f.t_start);
    const end = Math.min(range[1], f.t_start + (f.duration ?? 0));
    if (end - start < 0.7) continue;
    // "<camera>#<id>": chunks of one official camera count as a single angle.
    const id = f.source === "official" ? `${f.camera ?? "official"}#${f.id}` : f.id;
    byAngle.set(id, f);
    angles.push({ id, creatorId: f.creator_id, handle: f.handle ?? null, source: f.source, start, end, quality: f.quality });
  }

  // A true multicam needs every second covered by a camera placed in the show. When the
  // fan hand-picked clips, a montage is used instead so every pick is sure to appear.
  // The fire template is a montage by design: three acts over one piece of music.
  const fire = clip.look === "fire";
  /** Set by the fire template: text, fade, strobe and total length for the renderer. */
  let fireRender: { ass: string; fadeStart: number; introEnd: number; duration: number } | null = null;
  /** Words under the sound bed, relative to its start. Worked out early when a template cuts on them. */
  let bedWords: Word[] | null = null;

  let plan: EditPlan | null = null;
  if (sync && event.master_audio_path && angles.length && !ownOnly && picked.length === 0 && !fire) {
    plan = planEdit({
      timeline: { duration: event.duration ?? 0, beats: event.beats, energy: event.energy, moments: event.moments },
      angles,
      fanId,
      seed: v.seed,
      n: clip.n,
    });
  }

  let shots: ComposeShot[];
  let audio: { path: string; seek: number };
  let duration: number;
  let credits: { start: number; end: number; text: string }[] = [];
  /** Seconds on screen per footage row: on-screen credit and points. */
  const used = new Map<string, { row: FootageRow; seconds: number }>();
  const use = (row: FootageRow, seconds: number) => {
    const u = used.get(row.id) ?? { row, seconds: 0 };
    u.seconds += seconds;
    used.set(row.id, u);
  };
  const label = (f: FootageRow) => (f.source === "official" ? "" : f.creator_id === fanId ? "TU" : f.handle ? `@${f.handle}` : "");
  /** Where the sound starts on the show timeline, when it is the master recording. */
  let bedStart: number | null = null;

  if (plan) {
    bedStart = plan.start;
    shots = [];
    for (const s of plan.shots) {
      const f = byAngle.get(s.angleId)!;
      shots.push({ path: await store.download("footage", f.proxy_path!), seek: s.from - f.t_start!, duration: s.to - s.from });
      use(f, s.to - s.from);
      if (label(f)) credits.push({ start: s.from - plan.start, end: s.to - plan.start, text: label(f) });
    }
    audio = { path: await store.download("footage", event.master_audio_path!), seek: plan.start };
    duration = plan.end - plan.start;
  } else {
    // Montage: one continuous sound, pictures cut on its beat between all the clips,
    // whether or not they line up in time.
    const TARGET = fire ? FIRE_SECONDS : 15;
    const placed = sync ? pool.filter((f) => f.t_start !== null) : [];
    let beats: number[] = [];
    let bedSourceId: string | undefined;
    let available: number;

    if (event.master_audio_path && !ownOnly && placed.length > 0) {
      // The clean master recording, centred on a clip we know the place of.
      const anchor = placed.find((f) => f.creator_id === fanId) ?? placed[0];
      available = Math.min(TARGET, event.duration ?? TARGET);
      const centre = anchor.t_start! + (anchor.duration ?? 0) / 2;
      bedStart = Math.max(0, Math.min(centre - available / 2, (event.duration ?? available) - available));
      beats = event.beats.filter((b) => b >= bedStart! && b <= bedStart! + available).map((b) => b - bedStart!);
      audio = { path: await store.download("footage", event.master_audio_path), seek: bedStart };
    } else {
      // No master to lean on: the sound of the fan's own longest clip (or the longest pick).
      const own = pool.filter((f) => f.creator_id === fanId);
      const bed = [...(own.length ? own : pool)].sort((a, b) => (b.duration ?? 0) - (a.duration ?? 0))[0];
      const path = await store.download("footage", bed.proxy_path!);
      available = Math.min(TARGET, bed.duration ?? TARGET);
      const seek = Math.max(0, ((bed.duration ?? available) - available) / 2);
      try {
        beats = analyzeBeats(await decodePcm(path, { start: seek, duration: available })).beats;
      } catch {
        beats = []; // silent clip: the montage falls back to a steady rhythm
      }
      audio = { path, seek };
      bedSourceId = bed.id;
    }

    // Sung words under the bed: from the show transcript, or transcribed from the fan's clip.
    const readWords = async (): Promise<Word[]> => {
      if (bedStart !== null) {
        return event.words
          .filter((w) => w.s >= bedStart! && w.e <= bedStart! + available)
          .map((w) => ({ w: w.w, s: w.s - bedStart!, e: w.e - bedStart! }));
      }
      if (!process.env.ELEVENLABS_API_KEY) return [];
      const snippet = join(tmpdir(), `crowdcut-${clipId}.m4a`);
      try {
        await ffmpeg(["-y", "-ss", audio.seek.toFixed(3), "-t", available.toFixed(3), "-i", audio.path, "-vn", "-ac", "1", "-c:a", "aac", "-b:a", "96k", snippet]);
        return await transcribe(snippet, () => {});
      } catch {
        return []; // lyrics are worth having, not worth failing the clip for
      } finally {
        await rm(snippet, { force: true });
      }
    };

    const byId = new Map(pool.map((f) => [f.id, f]));
    let planned: { sourceId: string; seek: number; duration: number; speed?: number; pushIn?: number }[];
    if (fire) {
      if (pool.length < FIRE_MIN_CLIPS) throw new Error(FIRE_TOO_FEW);
      bedWords = await readWords();
      const sources = [];
      for (const f of pool) {
        const path = await store.download("footage", f.proxy_path!);
        sources.push({ id: f.id, duration: f.duration ?? 0, luma: await lumaCurve(path) });
      }
      const fp = planFire({ sources, beats, words: bedWords, available, seed: v.seed });
      planned = fp.shots;
      fireRender = { ass: buildFireAss(fp.text), fadeStart: fp.fadeStart, introEnd: fp.introEnd, duration: fp.duration };
    } else {
    const montage = planMontage({
      sources: pool.map((f) => ({
        id: f.id,
        own: f.creator_id === fanId,
        duration: f.duration ?? 0,
        tStart: sync ? f.t_start : null,
        quality: f.quality,
      })),
      beats,
      duration: available,
      bed: { sourceId: bedSourceId, seek: audio.seek, timelineStart: bedStart },
      seed: v.seed,
    });
    if (montage.shots.length === 0) throw new Error("Filmările sunt prea scurte ca să iasă un clip din ele.");
    planned = montage.shots;
    }

    shots = [];
    let at = 0;
    for (const s of planned) {
      const f = byId.get(s.sourceId)!;
      shots.push({ path: await store.download("footage", f.proxy_path!), seek: s.seek, duration: s.duration, speed: s.speed, pushIn: s.pushIn });
      use(f, s.duration);
      if (label(f)) credits.push({ start: at, end: at + s.duration, text: label(f) });
      at += s.duration;
    }
    duration = fireRender ? fireRender.duration : planned.reduce((sum, p) => sum + p.duration, 0);
  }

  const ownFootage = [...used.values()].some((u) => u.row.creator_id === fanId);
  // Official cameras are stored in chunks: two chunks of one camera are the same angle.
  const angleCount = new Set([...used.values()].map((u) => (u.row.source === "official" ? `official:${u.row.camera}` : u.row.id))).size;
  const solo = used.size === 1 && ownFootage;
  const contributorIds = [...new Set([...used.values()].map((u) => u.row.creator_id).filter((c): c is string => !!c && c !== fanId))];

  const mid = bedStart !== null ? bedStart + duration / 2 : -1;
  const bedEnd = bedStart !== null ? bedStart + duration : -1;
  const partOfShow = event.segments.find((s) => mid >= s.start && mid < s.end)?.label ?? null;
  const highlight = bedStart !== null ? (event.moments.find((m) => m.start < bedEnd && m.end > bedStart!)?.why ?? null) : null;
  let words =
    bedStart !== null
      ? event.words
          .filter((w) => w.s >= bedStart! && w.e <= bedEnd)
          .map((w) => ({ w: w.w, s: w.s - bedStart!, e: w.e - bedStart! }))
      : [];
  // When the sound is a fan's own clip there is no show transcript to lean on: transcribe
  // just the seconds used. Without an ElevenLabs key the clip simply has no subtitles.
  if (bedWords) words = bedWords;
  else if (bedStart === null && process.env.ELEVENLABS_API_KEY) {
    const snippet = join(tmpdir(), `crowdcut-${clipId}.m4a`);
    try {
      await ffmpeg(["-y", "-ss", audio.seek.toFixed(3), "-t", duration.toFixed(3), "-i", audio.path, "-vn", "-ac", "1", "-c:a", "aac", "-b:a", "96k", snippet]);
      words = await transcribe(snippet, () => {});
    } catch {
      words = []; // subtitles are worth having, not worth failing the clip for
    } finally {
      await rm(snippet, { force: true });
    }
  }
  // How many other people had their phones up for these exact seconds. A count only:
  // it says nothing about whose footage is used.
  const crowdCount =
    bedStart !== null
      ? new Set(
          all
            .filter(
              (f) =>
                f.source === "fan" &&
                f.creator_id !== fanId &&
                f.t_start !== null &&
                f.t_start < bedEnd &&
                f.t_start + (f.duration ?? 0) > bedStart!,
            )
            .map((f) => f.creator_id),
        ).size
      : 0;

  // 2. Scriu hook-ul
  await store.updateClip(clipId, { status: "writing" });
  const { text, source, reason } = await writeText({
    template: clip.template,
    eventTitle: event.title,
    ticketFor: campaign.title,
    theme: campaign.theme,
    partOfShow,
    highlight,
    lyrics: words.map((w) => w.w).join(" ") || null,
    angles: angleCount,
    alsoFilmedBy: crowdCount,
    ownFootage,
    ticketLink: TICKET_LINKS,
    variation: v,
  });

  const simple = (clip.format ?? "simple") === "simple";

  // 3. Montez clipul
  await store.updateClip(clipId, {
    status: "rendering",
    hook_text: text.hook_text,
    caption: text.caption,
    hashtags: text.hashtags,
    hook_score: text.hook_score,
    score_reasons: text.score_reasons,
  });
  const out = join(tmpdir(), `crowdcut-${clipId}.mp4`);
  try {
    await composeMulticam({
      shots,
      audio,
      outPath: out,
      cropDx: v.cropDx,
      cropDy: v.cropDy,
      look: fireRender ? FIRE_LOOK : lookFilter(clip.look),
      ...(fireRender
        ? { fadeOut: { start: fireRender.fadeStart, duration: 0.5 }, after: fireStrobe(fireRender.introEnd), padTo: fireRender.duration }
        : {}),
      // The fire template brings its own text: the lyric, word by word, in the intro and the outro only.
      ass: fireRender
        ? fireRender.ass
        : buildAss({
        // The simple format is subtitles only: big word-by-word captions, no hook on screen
        // (the hook is still written, for the caption card on the site), no camera labels.
        template: simple ? "karaoke" : clip.template,
        hookText: simple ? "" : text.hook_text,
        // With ticket links: the fan's code. Without: what the aftermovie promotes, and who made it.
        endTitle: TICKET_LINKS ? `Cod: ${clip.creator.code}` : campaign.title,
        // Handles keep their own casing: "@TALENT" is not the same account as "@talent".
        endSub: [TICKET_LINKS ? "LINK ÎN BIO" : `@${clip.creator.handle}`, angleCount > 1 ? `${angleCount} UNGHIURI` : null]
          .filter(Boolean)
          .join(" · "),
        duration,
        words,
        // Two words at a time, dead centre: it reads at a glance over any look.
        maxWords: simple ? 2 : 3,
        credits: simple ? [] : credits,
      }),
    });
    const videoUrl = await store.upload("clips", `renders/${clipId}.mp4`, out, "video/mp4");
    // A still with the hook on it, shown by the player while the video loads.
    const poster = `${out}.jpg`;
    try {
      await grabFrame(out, 0.4, poster, 540);
      await store.upload("clips", `renders/${clipId}.jpg`, poster, "image/jpeg");
    } catch {
      // only a preview image: never fail the clip over it
    } finally {
      await rm(poster, { force: true });
    }

    // Credit everyone whose footage is on screen.
    await store.setClipSources(
      clipId,
      [...used.values()].map((u) => ({ footage_id: u.row.id, creator_id: u.row.creator_id, seconds: +u.seconds.toFixed(2) })),
    );

    await store.updateClip(clipId, {
      status: "ready",
      video_url: videoUrl,
      plan: plan ? { start: plan.start, end: plan.end, bpm: plan.bpm, shots: plan.shots } : null,
      angle_count: angleCount,
      crowd_count: crowdCount,
      segment_label: partOfShow,
      solo,
    });

    // Points: the first clip for the owner, a feature for every contributor.
    await store.recomputeCreator(fanId);
    for (const id of contributorIds) await store.recomputeCreator(id);
  } finally {
    await rm(out, { force: true });
  }

  return {
    clipId,
    angles: angleCount,
    shots: shots.length,
    solo,
    text: source + (reason ? ` (${reason})` : ""),
    seconds: (Date.now() - t0) / 1000,
  };
}
