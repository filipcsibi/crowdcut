import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type SupabaseClient, createClient } from "@supabase/supabase-js";
import { requireEnv } from "./env.js";
import type { Bucket, Store } from "./store.js";
import type { CampaignRow, ClipRow, EventRow, FootageRow, JobRow } from "./types.js";

const CACHE = join(tmpdir(), "crowdcut-cache");

function must<T>(result: { data: T | null; error: { message: string } | null }, what: string): T {
  if (result.error) throw new Error(`${what}: ${result.error.message}`);
  if (result.data === null) throw new Error(`${what}: not found`);
  return result.data;
}
function ok(result: { error: { message: string } | null }, what: string) {
  if (result.error) throw new Error(`${what}: ${result.error.message}`);
}

/** Storage errors often arrive with an empty message (dropped connection, gateway timeout): show what there is. */
function describe(error: unknown): string {
  const e = error as { message?: string; status?: number; statusCode?: string; name?: string };
  return [e.name, e.status ?? e.statusCode, e.message].filter(Boolean).join(" ") || "no details (connection dropped?)";
}

/** Mobile and venue networks drop connections. Three tries, with a pause, before a job is failed. */
async function retry<T>(what: string, fn: () => Promise<T>): Promise<T> {
  let last: unknown;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      return await fn();
    } catch (e) {
      last = e;
      if (attempt < 3) await new Promise((r) => setTimeout(r, attempt * 2000));
    }
  }
  throw new Error(`${what} failed after 3 tries: ${(last as Error).message}`);
}

export class SupabaseStore implements Store {
  readonly db: SupabaseClient;
  private readonly pending = new Map<string, Promise<string>>();

  constructor() {
    this.db = createClient(requireEnv("NEXT_PUBLIC_SUPABASE_URL"), requireEnv("SUPABASE_SERVICE_ROLE_KEY"), {
      auth: { persistSession: false },
    });
  }

  async claimJob() {
    const { data, error } = await this.db.rpc("claim_job");
    if (error) throw new Error(`claim_job: ${error.message}`);
    return ((data as JobRow[] | null) ?? [])[0] ?? null;
  }

  async finishJob(id: string, error?: string) {
    ok(await this.db.from("jobs").update({ status: error ? "failed" : "done", error: error ?? null }).eq("id", id), "finishJob");
  }

  async enqueueRender(clipId: string) {
    const { error } = await this.db.from("jobs").insert({ kind: "render", clip_id: clipId });
    // 23505 = the unique index jobs_render_once: another ingest job got there first.
    if (error && error.code !== "23505") throw new Error(`enqueueRender: ${error.message}`);
  }

  async getEvent(id: string) {
    return must(await this.db.from("events").select("*").eq("id", id).maybeSingle(), `event ${id}`) as EventRow;
  }
  async updateEvent(id: string, patch: Record<string, unknown>) {
    ok(await this.db.from("events").update(patch).eq("id", id), "updateEvent");
  }
  async getCampaign(id: string) {
    return must(await this.db.from("campaigns").select("*").eq("id", id).maybeSingle(), `campaign ${id}`) as CampaignRow;
  }

  async getClip(id: string) {
    const row = must(
      await this.db
        .from("clips")
        .select("id, creator_id, campaign_id, template, format, look, source_mode, picks, n, status, creator:creators(id, code, handle)")
        .eq("id", id)
        .maybeSingle(),
      `clip ${id}`,
    );
    return row as unknown as ClipRow;
  }
  async updateClip(id: string, patch: Record<string, unknown>) {
    ok(await this.db.from("clips").update(patch).eq("id", id), "updateClip");
  }

  async getFootage(id: string) {
    return must(await this.db.from("footage").select("*").eq("id", id).maybeSingle(), `footage ${id}`) as FootageRow;
  }
  async insertFootage(row: Partial<FootageRow> & { event_id: string; source: "official" | "fan" }) {
    const { handle: _handle, ...clean } = row;
    const data = must(await this.db.from("footage").insert(clean).select("id").single(), "insertFootage");
    return (data as unknown as { id: string }).id;
  }
  async updateFootage(id: string, patch: Partial<FootageRow>) {
    const { handle: _handle, ...clean } = patch;
    ok(await this.db.from("footage").update(clean).eq("id", id), "updateFootage");
  }
  async deleteCameraFootage(eventId: string, camera: string) {
    const { data } = await this.db.from("footage").select("proxy_path").eq("event_id", eventId).eq("source", "official").eq("camera", camera);
    const paths = (data ?? []).map((r) => r.proxy_path as string).filter(Boolean);
    if (paths.length) await this.remove("footage", paths);
    ok(await this.db.from("footage").delete().eq("event_id", eventId).eq("source", "official").eq("camera", camera), "deleteCameraFootage");
  }
  async listClipFootage(clipId: string) {
    return must(await this.db.from("footage").select("*").eq("clip_id", clipId), "listClipFootage") as FootageRow[];
  }
  async listEventFootage(eventId: string) {
    const rows = must(
      await this.db.from("footage").select("*, creator:creators(handle)").eq("event_id", eventId).in("status", ["synced", "unmatched"]).not("proxy_path", "is", null).limit(5000),
      "listEventFootage",
    ) as (FootageRow & { creator: { handle: string } | null })[];
    return rows.map(({ creator, ...row }) => ({ ...row, handle: creator?.handle ?? null }));
  }

  async setClipSources(clipId: string, rows: { footage_id: string; creator_id: string | null; seconds: number }[]) {
    ok(await this.db.from("clip_sources").delete().eq("clip_id", clipId), "clear clip_sources");
    if (rows.length) ok(await this.db.from("clip_sources").insert(rows.map((r) => ({ ...r, clip_id: clipId }))), "setClipSources");
  }
  async recomputeCreator(creatorId: string) {
    ok(await this.db.rpc("recompute_creator", { p_creator: creatorId }), "recompute_creator");
  }

  download(bucket: Bucket, path: string): Promise<string> {
    const key = `${bucket}/${path}`;
    const local = join(CACHE, createHash("sha1").update(key).digest("hex") + (/\.\w{2,5}$/.exec(path)?.[0] ?? ""));
    if (existsSync(local)) return Promise.resolve(local);
    let p = this.pending.get(key);
    if (!p) {
      p = (async () => {
        await mkdir(CACHE, { recursive: true });
        const data = await retry(`download ${key}`, async () => {
          const res = await this.db.storage.from(bucket).download(path);
          if (res.error || !res.data) throw new Error(res.error ? describe(res.error) : "empty");
          return res.data;
        });
        await writeFile(local + ".part", Buffer.from(await data.arrayBuffer()));
        await rename(local + ".part", local);
        return local;
      })().finally(() => this.pending.delete(key));
      this.pending.set(key, p);
    }
    return p;
  }

  async upload(bucket: Bucket, path: string, localFile: string, contentType: string) {
    const body = await readFile(localFile);
    await retry(`upload ${bucket}/${path}`, async () => {
      const { error } = await this.db.storage.from(bucket).upload(path, body, { contentType, upsert: true, cacheControl: "31536000" });
      if (error) throw new Error(describe(error));
    });
    return bucket === "clips" ? this.db.storage.from(bucket).getPublicUrl(path).data.publicUrl : "";
  }

  async remove(bucket: Bucket, paths: string[]) {
    if (paths.length === 0) return;
    try {
      await retry(`remove ${bucket}/${paths[0]}`, async () => {
        const { error } = await this.db.storage.from(bucket).remove(paths);
        if (error) throw new Error(describe(error));
      });
    } catch (e) {
      // Never fail a job over cleanup, but never lose track of a file that should be gone:
      // for the uploads bucket these are people's raw videos.
      console.error(`[cleanup] ${(e as Error).message}. Left behind in ${bucket}: ${paths.join(", ")}`);
    }
  }
}
