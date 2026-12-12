/**
 * End-to-end against the REAL stack: Next API routes (localhost:3000), Supabase
 * database + storage, the worker's jobs, real Claude calls when a key is set.
 * Uses a throwaway event ("test-show") with synthetic footage and deletes
 * everything it created at the end (KEEP=1 to keep it).
 *
 *   npx tsx src/test/live-e2e.ts
 */
import "../env.js";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { requireEnv } from "../env.js";
import { ingestMaster } from "../event-ingest.js";
import { runJob } from "../index.js";
import { SupabaseStore } from "../store-supabase.js";
import { makeFanVideo, makeOfficialVideo, synthSong, writeWav } from "./synth.js";

const APP = process.env.APP_URL ?? "http://localhost:3000";
const EVENT = "test-show";
const SHOW = 60;

const store = new SupabaseStore();
const db = store.db;
const anon = createClient(requireEnv("NEXT_PUBLIC_SUPABASE_URL"), requireEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY"), {
  auth: { persistSession: false },
});
let failed = 0;
const check = (ok: boolean, msg: string) => {
  console.log(`${ok ? "OK  " : "FAIL"} ${msg}`);
  if (!ok) failed++;
};
const post = async (path: string, body: unknown, token?: string) => {
  const res = await fetch(APP + path, {
    method: "POST",
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  return { status: res.status, json: (await res.json().catch(() => ({}))) as Record<string, any> };
};

async function drain(label: string) {
  for (let job = await store.claimJob(); job; job = await store.claimJob()) {
    await runJob(store, job, (m) => console.log(`     ${label} ${m}`));
  }
}

const PASSWORD = "parola-de-test-123";
const mail = (name: string) => `test.live.${name}@example.com`;

/** Create an account through the real API and sign in with the anon key, like the browser does. */
async function account(name: string) {
  const reg = await post("/api/auth/register", { email: mail(name), password: PASSWORD, username: `test.live.${name}` });
  const session = await anon.auth.signInWithPassword({ email: mail(name), password: PASSWORD });
  const token = session.data.session?.access_token ?? "";
  const me = token ? await (await fetch(`${APP}/api/me`, { headers: { authorization: `Bearer ${token}` } })).json() : {};
  return { reg, token, me: me as { handle?: string; code?: string; secret?: string } };
}

async function cleanup() {
  // Test logins first: deleting a login deletes its profile.
  const { data: users } = await db.auth.admin.listUsers({ page: 1, perPage: 200 });
  for (const u of users?.users ?? []) {
    if (u.email?.startsWith("test.live.") && u.email.endsWith("@example.com")) await db.auth.admin.deleteUser(u.id);
  }
  const { data: footage } = await db.from("footage").select("id, proxy_path, source_path").eq("event_id", EVENT);
  const { data: clips } = await db.from("clips").select("id").eq("campaign_id", EVENT);
  const { data: ev } = await db.from("events").select("master_audio_path, fingerprint_path, cover_url").eq("id", EVENT).maybeSingle();
  await store.remove("footage", [
    ...(footage ?? []).map((f) => f.proxy_path).filter(Boolean),
    ...(ev ? [ev.master_audio_path, ev.fingerprint_path].filter(Boolean) : []),
  ]);
  await store.remove("uploads", (footage ?? []).map((f) => f.source_path).filter(Boolean));
  await store.remove("clips", [
    ...(footage ?? []).map((f) => `thumbs/${f.id}.jpg`),
    ...(clips ?? []).map((c) => `renders/${c.id}.mp4`),
    ...(ev?.cover_url ? [`covers/${String(ev.cover_url).split("/covers/")[1]}`] : []),
  ]);
  await db.from("events").delete().eq("id", EVENT); // cascades to campaign, footage, clips, jobs
  await db.from("creators").delete().like("handle", "test.live.%"); // any left from before accounts
}

async function main() {
  const dir = await mkdtemp(join(tmpdir(), "cc-live-"));
  try {
    await cleanup(); // leftovers of an interrupted run
    await db.from("events").insert({ id: EVENT, title: "Show de test", sort: 999 });
    await db.from("campaigns").insert({ id: EVENT, event_id: EVENT, title: "Show de test 2027", theme: "aftermovie", active: false, sort: 999 });

    // ---- Organiser: the same code path as `npm run event -- ... --master` ----
    const song = join(dir, "song.wav");
    await writeWav(song, synthSong(SHOW, 124, 31));
    const official = join(dir, "official.mp4");
    await makeOfficialVideo(song, official, SHOW);
    await ingestMaster(store, EVENT, official, { noAi: true, segments: [{ id: "s1", label: "Artist de test - Piesa", start: 0, end: SHOW }] });
    const event = await store.getEvent(EVENT);
    check(event.status === "ready" && !!event.fingerprint_path, `organiser ingest: event ready, ${event.bpm} BPM, ${event.beats.length} beats`);
    const { count: chunks } = await db.from("footage").select("id", { count: "exact", head: true }).eq("event_id", EVENT).eq("source", "official");
    check(chunks === 1, `official camera stored (${chunks} chunk)`);

    // ---- A fan, through the real API ----------------------------------------
    const fanClip = join(dir, "fan.mp4");
    await makeFanVideo({ songWav: song, out: fanClip, offset: 22.4, seconds: 12, label: "@fan", color: "0x1f6feb", noise: 0.3 });
    const bytes = await readFile(fanClip);

    // ---- Accounts -------------------------------------------------------------
    const ana = await account("ana");
    check(ana.reg.status === 200 && !!ana.token, `register + sign in with email and password, no confirmation email (${ana.reg.status})`);
    check(ana.me.handle === "test.live.ana" && !!ana.me.secret, `GET /api/me returns the profile of the signed-in fan (@${ana.me.handle})`);
    const dupName = await post("/api/auth/register", { email: mail("ana2"), password: PASSWORD, username: "TEST.LIVE.ANA" });
    check(dupName.status === 409 && dupName.json.error === "username_taken", "the same username in another letter case is refused");
    const dupMail = await post("/api/auth/register", { email: mail("ana"), password: PASSWORD, username: "test.live.other" });
    check(dupMail.status === 409 && dupMail.json.error === "email_taken", "a second account on the same email is refused");
    const weak = await post("/api/auth/register", { email: mail("weak"), password: "123", username: "test.live.weak" });
    check(weak.status === 400 && weak.json.error === "invalid_password", "a 3-character password is refused");
    const wrong = await anon.auth.signInWithPassword({ email: mail("ana"), password: "nu-e-parola" });
    check(!!wrong.error, "a wrong password does not sign in");
    await anon.auth.signInWithPassword({ email: mail("ana"), password: PASSWORD });
    const anonymous = await post("/api/submissions", { campaignId: EVENT, look: "mono", files: [], rights: false, share: false });
    check(anonymous.status === 401, "making a clip without being signed in is refused");
    const noToken = await fetch(`${APP}/api/me`);
    check(noToken.status === 401, "GET /api/me without a session is refused");

    const sub = await post("/api/submissions", {
      campaignId: EVENT, look: "mono",
      files: [{ name: "fan.mp4", size: bytes.length, title: "Artist de Probă live" }], rights: true, share: true,
    }, ana.token);
    check(sub.status === 200 && sub.json.uploads?.length === 1 && sub.json.creator?.handle === "test.live.ana", `POST /api/submissions -> ${sub.status}, 1 signed upload, clip belongs to @${sub.json.creator?.handle}`);
    const { clipId, uploads } = sub.json;
    const creator = { code: ana.me.code!, secret: ana.me.secret! };

    const up = await anon.storage.from("uploads").uploadToSignedUrl(uploads[0].path, uploads[0].token, bytes, { contentType: "video/mp4" });
    check(!up.error, `browser-style upload to the signed URL${up.error ? `: ${up.error.message}` : ""}`);

    const start = await post(`/api/submissions/${clipId}/start`, { uploaded: [uploads[0].footageId] });
    check(start.status === 200 && start.json.queued === 1, `POST start -> ${start.status}, ${start.json.queued} file queued`);
    const again = await post(`/api/submissions/${clipId}/start`, { uploaded: [uploads[0].footageId] });
    check(again.status === 404, "a second start is refused (no duplicate jobs)");

    const t0 = Date.now();
    await drain("worker");
    const seconds = (Date.now() - t0) / 1000;

    const status = await (await fetch(`${APP}/api/clips/${clipId}`)).json();
    check(status.status === "ready" && !!status.video_url, `clip is ready after ${seconds.toFixed(1)}s of worker time`);
    check(status.footage?.[0]?.status === "synced", `the upload was found in the show (${status.footage?.[0]?.status})`);
    check(status.angle_count >= 2, `multicam: ${status.angle_count} angles`);
    check(typeof status.caption === "string" && status.caption.endsWith("#ad") && !/link/i.test(status.caption), `caption: "${status.caption}"`);
    check(typeof status.hook_text === "string" && status.hook_text.split(" ").length <= 7, `hook: "${status.hook_text}" (score ${status.hook_score})`);
    const { data: saved } = await db.from("clips").select("format, look").eq("id", clipId).single();
    check(saved?.format === "simple" && saved?.look === "mono", `clip stored with format ${saved?.format}, look ${saved?.look}`);
    check(status.segment_label === "Artist de test - Piesa", `part of the show: ${status.segment_label}`);
    const video = await fetch(status.video_url, { method: "HEAD" });
    check(video.ok && Number(video.headers.get("content-length")) > 100_000, `rendered video is public: ${video.status}, ${(Number(video.headers.get("content-length")) / 1e6).toFixed(2)} MB`);

    const { data: f } = await db.from("footage").select("t_start, status, quality, approved, source_path").eq("id", uploads[0].footageId).single();
    check(Math.abs((f?.t_start ?? 0) - 22.4) < 0.05, `synced at ${f?.t_start}s (true 22.4s), AI shot quality ${f?.quality}, approved for others: ${f?.approved}`);
    // Checked by listing, not by downloading: for about a minute after a delete the storage
    // CDN still answers the service key from cache (the anon key and keyless requests are refused).
    const listed = await db.storage.from("uploads").list(EVENT);
    const name = String(f!.source_path).split("/").pop();
    check(!listed.error && !(listed.data ?? []).some((o) => o.name === name), "the original upload was deleted from storage");
    const secretLeak = await anon.from("creators").select("secret").eq("code", creator.code);
    check(!!secretLeak.error, "the anon key cannot read the creator's secret");
    const footageLeak = await anon.from("footage").select("id").eq("event_id", EVENT);
    check(!!footageLeak.error || (footageLeak.data ?? []).length === 0, "the anon key cannot read footage");

    // ---- Coins and shop -------------------------------------------------------
    const wallet = await post("/api/wallet", { code: creator.code, secret: creator.secret });
    check(wallet.json.balance === 50 && wallet.json.owner === true, `wallet: ${wallet.json.balance} coins for the first aftermovie`);
    const poor = await post("/api/shop/redeem", { code: creator.code, secret: creator.secret, itemId: "tricou" });
    check(poor.status === 409 && poor.json.error === "not_enough_coins", "a 600-coin t-shirt is refused with 50 coins");
    const thief = await post("/api/shop/redeem", { code: creator.code, secret: "00000000-0000-4000-8000-000000000000", itemId: "sticker-pack" });
    check(thief.status === 403, "someone who only knows the public code cannot spend the coins");

    // A second aftermovie with no new footage: +20 coins, and a different edit.
    const sub2 = await post("/api/submissions", { campaignId: EVENT, look: "vibrant", files: [], rights: false, share: false }, ana.token);
    await drain("worker");
    const status2 = await (await fetch(`${APP}/api/clips/${sub2.json.clipId}`)).json();
    check(status2.status === "ready", `second aftermovie (no new upload) is ready: "${status2.hook_text}"`);
    // The gallery lists the shared upload, and a gallery-only clip can be made from a pick.
    const gallery = await (await fetch(`${APP}/c/${EVENT}/galerie`)).text();
    check(gallery.includes("Alege din galerie"), "the campaign gallery page renders");
    const { data: titled } = await db.from("footage").select("title").eq("id", uploads[0].footageId).single();
    check(titled?.title === "Artist de Probă live", `the fan's title is stored on the footage ("${titled?.title}")`);
    const { data: shared } = await db.from("footage").select("id, approved").eq("id", uploads[0].footageId).single();
    await db.from("footage").update({ approved: true }).eq("id", uploads[0].footageId); // synthetic frames score too low to auto-approve
    const listed2 = await (await fetch(`${APP}/c/${EVENT}/galerie`)).text();
    check(listed2.includes("Artist de Probă live"), "the title shows up in the gallery once the clip is shared");
    const bob = await account("bob");
    const sub3 = await post("/api/submissions", { campaignId: EVENT, look: "retro", mode: "gallery", picks: [uploads[0].footageId], files: [], rights: false, share: false }, bob.token);
    await drain("worker");
    const status3 = await (await fetch(`${APP}/api/clips/${sub3.json.clipId}`)).json();
    check(status3.status === "ready" && status3.credits?.includes("test.live.ana"), `gallery-only clip from a hand-picked clip is ready and credits its owner (auto-approved before: ${shared?.approved})`);
    const none = await post("/api/submissions", { campaignId: EVENT, mode: "own", files: [], rights: false, share: false }, bob.token);
    check(none.status === 400 && none.json.error === "own_needs_files", "'only my clips' with no upload is refused");

    const wallet2 = await post("/api/wallet", { code: creator.code, secret: creator.secret });
    // 50 first aftermovie + 20 second + 25 because her footage appeared in bob's clip.
    check(wallet2.json.balance === 95, `wallet: ${wallet2.json.balance} coins (50 + 20 + 25 for being featured)`);
  } finally {
    if (process.env.KEEP) console.log("KEEP=1: test data left in place");
    else await cleanup();
    await rm(dir, { recursive: true, force: true });
  }
  console.log(failed ? `\n${failed} FAILED` : "\nall passed");
  process.exit(failed ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
