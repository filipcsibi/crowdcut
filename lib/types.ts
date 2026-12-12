export type TemplateId = "drop" | "karaoke" | "reaction" | "pov";
export type Level = "Bronze" | "Silver" | "Gold" | "Platinum";
export type Theme = "aftermovie" | "throwback" | "artist";

export type Segment = {
  id: string;
  label: string;
  artist?: string;
  song?: string;
  start: number;
  end: number;
};

/** One show. Its footage (official cameras + fans' phones) sits on one timeline. */
export type EventSummary = {
  id: string;
  title: string;
  venue: string | null;
  happened_on: string | null;
  status: "draft" | "processing" | "ready" | "failed";
  duration: number | null;
};

/** A promotion built on an event's footage. Carries the ticket being sold. */
export type Campaign = {
  id: string;
  event_id: string;
  title: string;
  subtitle: string | null;
  theme: Theme;
  cover_url: string | null;
  reward_copy: string | null;
  ticket_name: string;
  ticket_description: string | null;
  ticket_price_bani: number;
  event: EventSummary;
};

export type Creator = {
  id: string;
  handle: string;
  code: string;
  points: number;
  level: Level;
};

export type ClipStatus =
  | "uploading"
  | "syncing"
  | "queued"
  | "picking"
  | "writing"
  | "rendering"
  | "ready"
  | "failed";

export type FootageStatus =
  "uploading" | "queued" | "processing" | "synced" | "unmatched" | "failed";

export type Clip = {
  id: string;
  creator_id: string;
  campaign_id: string;
  template: TemplateId;
  hook_text: string | null;
  caption: string | null;
  hashtags: string[] | null;
  hook_score: number | null;
  score_reasons?: string[] | null;
  video_url: string | null;
  status: ClipStatus;
  angle_count: number | null;
  solo: boolean;
  views: number;
  views_simulated: boolean;
  created_at?: string;
};

export type LeaderboardRow = {
  id: string;
  handle: string;
  code: string;
  points: number;
  level: Level;
  tickets: number;
  clips: number;
  has_simulated: boolean;
};

export type ShopItem = {
  id: string;
  title: string;
  subtitle: string | null;
  kind: "ticket" | "merch" | "experience" | "cash";
  price: number;
  /** null = unlimited */
  stock: number | null;
  coming_soon: boolean;
};
