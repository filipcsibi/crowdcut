export type TemplateId = "drop" | "karaoke" | "reaction" | "pov";
export type Word = { w: string; s: number; e: number };

export type Segment = { id: string; label: string; artist?: string; song?: string; start: number; end: number };
export type Moment = {
  id: string;
  start: number;
  end: number;
  type: "drop" | "hook" | "quote" | "visual";
  why: string;
  hook_potential: number;
};

export type EventRow = {
  id: string;
  title: string;
  venue: string | null;
  starts_at: string | null;
  status: string;
  master_audio_path: string | null;
  fingerprint_path: string | null;
  duration: number | null;
  bpm: number | null;
  beats: number[];
  energy: number[];
  segments: Segment[];
  moments: Moment[];
  words: Word[];
  auto_approve: boolean;
};

export type CampaignRow = {
  id: string;
  event_id: string;
  title: string;
  theme: "aftermovie" | "throwback" | "artist";
  segment_id: string | null;
};

export type FootageRow = {
  id: string;
  event_id: string;
  creator_id: string | null;
  /** Joined in for credits */
  handle?: string | null;
  source: "official" | "fan";
  camera: string | null;
  clip_id: string | null;
  source_path: string | null;
  proxy_path: string | null;
  thumb_url: string | null;
  duration: number | null;
  t_start: number | null;
  confidence: number | null;
  captured_at: string | null;
  status: "uploading" | "queued" | "processing" | "synced" | "unmatched" | "failed";
  shared_consent: boolean;
  approved: boolean;
  quality: number;
  tags: string[] | null;
  error: string | null;
};

export type ClipRow = {
  id: string;
  creator_id: string;
  campaign_id: string;
  template: TemplateId;
  /** Edit format. 'simple' = subtitles only, plus a colour look. */
  format: string;
  look: string;
  /** 'own' = only the fan's uploads, 'gallery' = only shared + official footage, 'mix' = both. */
  source_mode: "own" | "mix" | "gallery";
  /** Gallery clips the fan picked by hand. Empty = let the editor choose. */
  picks: string[];
  n: number;
  status: string;
  creator: { id: string; code: string; handle: string };
};

export type JobRow = {
  id: string;
  kind: "ingest" | "render";
  clip_id: string | null;
  footage_id: string | null;
};

export type ClipText = {
  hook_text: string;
  hook_angle: string;
  caption: string;
  hashtags: string[];
  caption_style: string;
  /** null when the text came from the fallback library: we do not invent a score. */
  hook_score: number | null;
  score_reasons: string[];
};
