/** A Store backed by a folder and in-memory tables. For tests only. */
import { randomUUID } from "node:crypto";
import { copyFile, mkdir, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { Bucket, Store } from "./store.js";
import type { CampaignRow, ClipRow, EventRow, FootageRow, JobRow } from "./types.js";

type LocalJob = JobRow & { status: "queued" | "running" | "done" | "failed"; error?: string };

export class LocalStore implements Store {
  events = new Map<string, EventRow>();
  campaigns = new Map<string, CampaignRow>();
  creators = new Map<string, { id: string; code: string; handle: string }>();
  clips = new Map<string, Record<string, unknown> & { id: string; creator_id: string }>();
  footage = new Map<string, FootageRow>();
  jobs: LocalJob[] = [];
  sources = new Map<string, { footage_id: string; creator_id: string | null; seconds: number }[]>();
  recomputed: string[] = [];

  constructor(readonly root: string) {}

  file(bucket: Bucket, path: string) {
    return join(this.root, bucket, path);
  }

  addJob(job: Omit<JobRow, "id">) {
    this.jobs.push({ ...job, id: randomUUID(), status: "queued" });
  }

  async claimJob() {
    const job = this.jobs.find((j) => j.status === "queued");
    if (!job) return null;
    job.status = "running";
    return job;
  }
  async finishJob(id: string, error?: string) {
    const job = this.jobs.find((j) => j.id === id)!;
    job.status = error ? "failed" : "done";
    job.error = error;
  }
  async enqueueRender(clipId: string) {
    if (this.jobs.some((j) => j.kind === "render" && j.clip_id === clipId)) return;
    this.addJob({ kind: "render", clip_id: clipId, footage_id: null });
  }

  async getEvent(id: string) {
    const e = this.events.get(id);
    if (!e) throw new Error(`event ${id}: not found`);
    return e;
  }
  async updateEvent(id: string, patch: Record<string, unknown>) {
    Object.assign(await this.getEvent(id), patch);
  }
  async getCampaign(id: string) {
    const c = this.campaigns.get(id);
    if (!c) throw new Error(`campaign ${id}: not found`);
    return c;
  }

  async getClip(id: string) {
    const c = this.clips.get(id);
    if (!c) throw new Error(`clip ${id}: not found`);
    return { ...c, creator: this.creators.get(c.creator_id)! } as unknown as ClipRow;
  }
  async updateClip(id: string, patch: Record<string, unknown>) {
    Object.assign(this.clips.get(id)!, patch);
  }

  async getFootage(id: string) {
    const f = this.footage.get(id);
    if (!f) throw new Error(`footage ${id}: not found`);
    return f;
  }
  async insertFootage(row: Partial<FootageRow> & { event_id: string; source: "official" | "fan" }) {
    const id = randomUUID();
    this.footage.set(id, {
      creator_id: null, camera: null, clip_id: null, source_path: null, proxy_path: null, thumb_url: null,
      duration: null, t_start: null, confidence: null, captured_at: null, status: "uploading",
      shared_consent: false, approved: false, quality: 0.5, tags: null, error: null,
      ...row,
      id,
    });
    return id;
  }
  async updateFootage(id: string, patch: Partial<FootageRow>) {
    Object.assign(await this.getFootage(id), patch);
  }
  async deleteCameraFootage(eventId: string, camera: string) {
    for (const [id, f] of this.footage) {
      if (f.event_id === eventId && f.source === "official" && f.camera === camera) this.footage.delete(id);
    }
  }
  async listClipFootage(clipId: string) {
    return [...this.footage.values()].filter((f) => f.clip_id === clipId);
  }
  async listEventFootage(eventId: string) {
    return [...this.footage.values()]
      .filter((f) => f.event_id === eventId && (f.status === "synced" || f.status === "unmatched") && f.proxy_path)
      .map((f) => ({ ...f, handle: f.creator_id ? (this.creators.get(f.creator_id)?.handle ?? null) : null }));
  }

  async setClipSources(clipId: string, rows: { footage_id: string; creator_id: string | null; seconds: number }[]) {
    this.sources.set(clipId, rows);
  }
  async recomputeCreator(creatorId: string) {
    this.recomputed.push(creatorId);
  }

  async download(bucket: Bucket, path: string) {
    return this.file(bucket, path);
  }
  async upload(bucket: Bucket, path: string, localFile: string) {
    const dest = this.file(bucket, path);
    await mkdir(dirname(dest), { recursive: true });
    await copyFile(localFile, dest);
    return bucket === "clips" ? `local://${bucket}/${path}` : "";
  }
  async remove(bucket: Bucket, paths: string[]) {
    for (const p of paths) await rm(this.file(bucket, p), { force: true });
  }
}
