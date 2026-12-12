/**
 * Everything the worker needs from the outside world. Two implementations:
 * SupabaseStore (production) and LocalStore (a folder on disk, used by the
 * end-to-end test so the whole job flow can run with no keys).
 */
import type { CampaignRow, ClipRow, EventRow, FootageRow, JobRow } from "./types.js";

export type Bucket = "uploads" | "footage" | "clips";

export interface Store {
  claimJob(): Promise<JobRow | null>;
  finishJob(id: string, error?: string): Promise<void>;
  /** Idempotent: several ingest jobs may call it for the same clip. */
  enqueueRender(clipId: string): Promise<void>;

  getEvent(id: string): Promise<EventRow>;
  updateEvent(id: string, patch: Record<string, unknown>): Promise<void>;
  getCampaign(id: string): Promise<CampaignRow>;

  getClip(id: string): Promise<ClipRow>;
  updateClip(id: string, patch: Record<string, unknown>): Promise<void>;

  getFootage(id: string): Promise<FootageRow>;
  insertFootage(row: Partial<FootageRow> & { event_id: string; source: "official" | "fan" }): Promise<string>;
  updateFootage(id: string, patch: Partial<FootageRow>): Promise<void>;
  deleteCameraFootage(eventId: string, camera: string): Promise<void>;
  listClipFootage(clipId: string): Promise<FootageRow[]>;
  /** Every usable file of the event (placed in the show or not), with the owner's handle. */
  listEventFootage(eventId: string): Promise<FootageRow[]>;

  setClipSources(clipId: string, rows: { footage_id: string; creator_id: string | null; seconds: number }[]): Promise<void>;
  recomputeCreator(creatorId: string): Promise<void>;

  /** Returns a local path. Cached: the same object is downloaded once. */
  download(bucket: Bucket, path: string): Promise<string>;
  /** Returns the public URL for the public bucket, "" otherwise. */
  upload(bucket: Bucket, path: string, localFile: string, contentType: string): Promise<string>;
  remove(bucket: Bucket, paths: string[]): Promise<void>;
}
