import "server-only";
import { timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { hasSupabaseAdmin, supabaseAdmin } from "./supabase";
import type { Segment } from "./types";

export const ORG_COOKIE = "cc_org";

/** The organiser area is behind one shared key (ORG_ADMIN_KEY). Good enough for a demo, not for production. */
export function orgKeyMatches(candidate: string | undefined | null) {
  const key = process.env.ORG_ADMIN_KEY;
  if (!key || !candidate) return false;
  const a = Buffer.from(key);
  const b = Buffer.from(candidate);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function orgAuthorized() {
  return orgKeyMatches((await cookies()).get(ORG_COOKIE)?.value);
}

export const HEAT_STEP = 5;

export type OrgFootage = {
  id: string;
  source: "official" | "fan";
  camera: string | null;
  handle: string | null;
  thumb_url: string | null;
  t_start: number | null;
  duration: number | null;
  status: string;
  approved: boolean;
  shared_consent: boolean;
  quality: number;
  tags: string[] | null;
};

export type OrgEvent = {
  demo: boolean;
  id: string;
  title: string;
  status: string;
  duration: number;
  bpm: number | null;
  segments: Segment[];
  /** Loudness, resampled to one value per HEAT_STEP seconds, 0..1 */
  energy: number[];
  /** Fans filming during each HEAT_STEP seconds */
  heat: number[];
  peaks: { at: number; fans: number; label: string | null }[];
  stats: {
    fans: number;
    files: number;
    synced: number;
    unmatched: number;
    officialCameras: number;
    aftermovies: number;
    tickets: number;
    revenueBani: number;
  };
  footage: OrgFootage[];
  sellers: {
    handle: string;
    code: string;
    tickets: number;
    revenueBani: number;
  }[];
};

function buildHeat(
  footage: {
    creator: string | null;
    t_start: number | null;
    duration: number | null;
  }[],
  duration: number,
) {
  const n = Math.max(1, Math.ceil(duration / HEAT_STEP));
  const sets = Array.from({ length: n }, () => new Set<string>());
  for (const f of footage) {
    if (f.t_start === null || !f.creator) continue;
    const lo = Math.max(0, Math.floor(f.t_start / HEAT_STEP));
    const hi = Math.min(
      n - 1,
      Math.floor((f.t_start + (f.duration ?? 0)) / HEAT_STEP),
    );
    for (let i = lo; i <= hi; i++) sets[i].add(f.creator);
  }
  return sets.map((s) => s.size);
}

function findPeaks(heat: number[], segments: Segment[]) {
  const order = heat
    .map((fans, i) => ({ fans, i }))
    .filter((p) => p.fans > 0)
    .sort((a, b) => b.fans - a.fans);
  const picked: { fans: number; i: number }[] = [];
  for (const p of order) {
    // Peaks at least 30 seconds apart: five different moments, not one moment five times.
    if (picked.every((q) => Math.abs(q.i - p.i) * HEAT_STEP >= 30))
      picked.push(p);
    if (picked.length === 5) break;
  }
  return picked.map((p) => {
    const at = p.i * HEAT_STEP;
    return {
      at,
      fans: p.fans,
      label: segments.find((s) => at >= s.start && at < s.end)?.label ?? null,
    };
  });
}

function resample(values: number[], sourceStep: number, duration: number) {
  const n = Math.max(1, Math.ceil(duration / HEAT_STEP));
  const per = Math.max(1, Math.round(HEAT_STEP / sourceStep));
  return Array.from({ length: n }, (_, i) => {
    const slice = values.slice(i * per, (i + 1) * per);
    return slice.length ? Math.max(...slice) : 0;
  });
}

export async function listOrgEvents() {
  if (!hasSupabaseAdmin) return [];
  const { data } = await supabaseAdmin()
    .from("events")
    .select("id, title, status, venue, happened_on")
    .order("sort");
  return data ?? [];
}

export async function getOrgEvent(eventId: string): Promise<OrgEvent | null> {
  if (eventId === "demo" || !hasSupabaseAdmin)
    return eventId === "demo" ? demoOrgEvent() : null;
  const db = supabaseAdmin();
  const { data: event } = await db
    .from("events")
    .select("id, title, status, duration, bpm, segments, energy")
    .eq("id", eventId)
    .maybeSingle();
  if (!event) return null;

  const [{ data: rows }, { data: campaigns }] = await Promise.all([
    db
      .from("footage")
      .select(
        "id, source, camera, creator_id, thumb_url, t_start, duration, status, approved, shared_consent, quality, tags, creator:creators(handle)",
      )
      .eq("event_id", eventId)
      .order("t_start", { ascending: true, nullsFirst: false })
      .limit(2000),
    db.from("campaigns").select("id").eq("event_id", eventId),
  ]);
  const campaignIds = (campaigns ?? []).map((c) => c.id);
  const [{ count: aftermovies }, { data: sales }] = await Promise.all([
    db
      .from("clips")
      .select("id", { count: "exact", head: true })
      .in("campaign_id", campaignIds)
      .eq("status", "ready"),
    db
      .from("sales")
      .select("amount, creator:creators(handle, code)")
      .in("campaign_id", campaignIds),
  ]);

  type Row = OrgFootage & {
    creator_id: string | null;
    creator: { handle: string } | null;
  };
  const footage = ((rows ?? []) as unknown as Row[]).map(
    ({ creator, ...f }) => ({ ...f, handle: creator?.handle ?? null }),
  );
  const fan = footage.filter((f) => f.source === "fan");
  const duration =
    (event.duration as number | null) ??
    Math.max(0, ...footage.map((f) => (f.t_start ?? 0) + (f.duration ?? 0)));
  const segments = (event.segments ?? []) as Segment[];
  const heat = buildHeat(
    fan.map((f) => ({
      creator: f.creator_id,
      t_start: f.t_start,
      duration: f.duration,
    })),
    duration,
  );

  const bySeller = new Map<
    string,
    { handle: string; code: string; tickets: number; revenueBani: number }
  >();
  for (const s of (sales ?? []) as unknown as {
    amount: number;
    creator: { handle: string; code: string } | null;
  }[]) {
    if (!s.creator) continue;
    const row = bySeller.get(s.creator.code) ?? {
      ...s.creator,
      tickets: 0,
      revenueBani: 0,
    };
    row.tickets++;
    row.revenueBani += s.amount;
    bySeller.set(s.creator.code, row);
  }

  return {
    demo: false,
    id: event.id,
    title: event.title,
    status: event.status,
    duration,
    bpm: event.bpm,
    segments,
    energy: resample((event.energy ?? []) as number[], 0.5, duration),
    heat,
    peaks: findPeaks(heat, segments),
    stats: {
      fans: new Set(fan.map((f) => f.creator_id)).size,
      files: fan.length,
      synced: fan.filter((f) => f.status === "synced").length,
      unmatched: fan.filter((f) => f.status === "unmatched").length,
      officialCameras: new Set(
        footage.filter((f) => f.source === "official").map((f) => f.camera),
      ).size,
      aftermovies: aftermovies ?? 0,
      tickets: (sales ?? []).length,
      revenueBani: (sales ?? []).reduce(
        (sum, s) => sum + (s.amount as number),
        0,
      ),
    },
    footage: footage.map((f) => {
      const copy: OrgFootage & { creator_id?: string | null } = { ...f };
      delete copy.creator_id;
      return copy;
    }),
    sellers: [...bySeller.values()]
      .sort((a, b) => b.tickets - a.tickets)
      .slice(0, 10),
  };
}

/** Made-up numbers so the dashboard can be seen before any event exists. Always labelled as demo. */
function demoOrgEvent(): OrgEvent {
  const duration = 900;
  const segments: Segment[] = [
    { id: "s1", label: "Artist Unu · Intro", start: 0, end: 180 },
    { id: "s2", label: "Artist Unu · Hitul", start: 180, end: 420 },
    { id: "s3", label: "Artist Doi · Feat", start: 420, end: 640 },
    { id: "s4", label: "Artist Doi · Final", start: 640, end: 900 },
  ];
  let seed = 11;
  const rand = () =>
    (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const names = [
    "ana",
    "bogdan",
    "carla",
    "dan",
    "eva",
    "florin",
    "geo",
    "horia",
    "ioana",
    "julia",
    "kevin",
    "luca",
  ];
  const hot = [205, 300, 470, 700, 860];
  const footage: (OrgFootage & { creator: string })[] = [];
  for (let i = 0; i < 46; i++) {
    const centre =
      rand() < 0.7
        ? hot[Math.floor(rand() * hot.length)] + (rand() - 0.5) * 50
        : rand() * duration;
    const len = 8 + rand() * 30;
    const who = names[Math.floor(rand() * names.length)];
    const status = rand() < 0.9 ? "synced" : "unmatched";
    footage.push({
      id: `demo-${i}`,
      source: "fan",
      camera: null,
      handle: who,
      creator: who,
      thumb_url: null,
      t_start:
        status === "synced"
          ? Math.max(0, Math.min(duration - len, centre - len / 2))
          : null,
      duration: len,
      status,
      approved: status === "synced" && rand() < 0.8,
      shared_consent: rand() < 0.85,
      quality: 0.3 + rand() * 0.65,
      tags: null,
    });
  }
  footage.sort((a, b) => (a.t_start ?? 1e9) - (b.t_start ?? 1e9));
  const heat = buildHeat(footage, duration);
  const n = Math.ceil(duration / HEAT_STEP);
  return {
    demo: true,
    id: "demo",
    title: "Eveniment demo",
    status: "ready",
    duration,
    bpm: 126,
    segments,
    energy: Array.from({ length: n }, (_, i) => {
      const t = i * HEAT_STEP;
      const near = Math.min(...hot.map((h) => Math.abs(h - t)));
      return Math.max(
        0.25,
        Math.min(1, 1 - near / 220 + (rand() - 0.5) * 0.15),
      );
    }),
    heat,
    peaks: findPeaks(heat, segments),
    stats: {
      fans: new Set(footage.map((f) => f.creator)).size,
      files: footage.length,
      synced: footage.filter((f) => f.status === "synced").length,
      unmatched: footage.filter((f) => f.status === "unmatched").length,
      officialCameras: 2,
      aftermovies: 31,
      tickets: 14,
      revenueBani: 14 * 59900,
    },
    footage: footage.map((f) => {
      const copy: OrgFootage & { creator?: string } = { ...f };
      delete copy.creator;
      return copy;
    }),
    sellers: [
      { handle: "carla", code: "DEMO01", tickets: 5, revenueBani: 5 * 59900 },
      { handle: "ana", code: "DEMO02", tickets: 4, revenueBani: 4 * 59900 },
      { handle: "kevin", code: "DEMO03", tickets: 3, revenueBani: 3 * 59900 },
      { handle: "ioana", code: "DEMO04", tickets: 2, revenueBani: 2 * 59900 },
    ],
  };
}
