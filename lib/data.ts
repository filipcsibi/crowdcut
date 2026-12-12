import "server-only";
import { STATIC_CAMPAIGNS, STATIC_SHOP } from "./static-data";
import {
  hasSupabase,
  hasSupabaseAdmin,
  supabaseAdmin,
  supabaseAnon,
} from "./supabase";
import type {
  Campaign,
  Clip,
  Creator,
  LeaderboardRow,
  ShopItem,
} from "./types";

const CAMPAIGN_SELECT =
  "id, event_id, title, subtitle, theme, cover_url, reward_copy, ticket_name, ticket_description, ticket_price_bani, event:events(id, title, venue, happened_on, status, duration)";

export async function getCampaigns(): Promise<Campaign[]> {
  if (!hasSupabase) return STATIC_CAMPAIGNS;
  const { data, error } = await supabaseAnon()
    .from("campaigns")
    .select(CAMPAIGN_SELECT)
    .eq("active", true)
    .order("sort");
  if (error) throw new Error(error.message);
  return data as unknown as Campaign[];
}

export async function getCampaign(id: string): Promise<Campaign | null> {
  if (!hasSupabase) return STATIC_CAMPAIGNS.find((c) => c.id === id) ?? null;
  const { data, error } = await supabaseAnon()
    .from("campaigns")
    .select(CAMPAIGN_SELECT)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data as unknown as Campaign | null;
}

export async function getCreatorByCode(code: string): Promise<Creator | null> {
  if (!hasSupabase) return null;
  const { data, error } = await supabaseAnon()
    .from("creators")
    .select("id, handle, code, points, level")
    .eq("code", code.toUpperCase())
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data as Creator | null;
}

export async function getCreatorClips(creatorId: string): Promise<Clip[]> {
  const { data, error } = await supabaseAnon()
    .from("clips")
    .select("*")
    .eq("creator_id", creatorId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return data as Clip[];
}

export async function getTicketCount(creatorId: string): Promise<number> {
  const { count, error } = await supabaseAnon()
    .from("sales")
    .select("id", { count: "exact", head: true })
    .eq("creator_id", creatorId);
  if (error) throw new Error(error.message);
  return count ?? 0;
}

/** In how many OTHER people's aftermovies this creator's footage appears. */
export async function getFeatureCount(creatorId: string): Promise<number> {
  if (!hasSupabaseAdmin) return 0;
  const { data, error } = await supabaseAdmin()
    .from("clip_sources")
    .select("clip_id, clip:clips!inner(creator_id)")
    .eq("creator_id", creatorId)
    .neq("clip.creator_id", creatorId);
  if (error) return 0;
  return new Set((data ?? []).map((r) => r.clip_id)).size;
}

/** The campaign a creator's ticket link sells for: the one of their latest aftermovie. */
export async function getCreatorCampaign(
  creatorId: string | null,
): Promise<Campaign | null> {
  if (hasSupabase && creatorId) {
    const { data } = await supabaseAnon()
      .from("clips")
      .select("campaign_id")
      .eq("creator_id", creatorId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (data) return getCampaign(data.campaign_id);
  }
  return (await getCampaigns())[0] ?? null;
}

export async function getLeaderboard(limit = 8): Promise<LeaderboardRow[]> {
  if (!hasSupabase) return [];
  const { data, error } = await supabaseAnon()
    .from("leaderboard")
    .select("*")
    .order("points", { ascending: false })
    .order("tickets", { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return data as LeaderboardRow[];
}

export async function getShopItems(): Promise<ShopItem[]> {
  if (!hasSupabase) return STATIC_SHOP;
  const { data, error } = await supabaseAnon()
    .from("shop_items")
    .select("id, title, subtitle, kind, price, stock, coming_soon")
    .eq("active", true)
    .order("sort");
  if (error) throw new Error(error.message);
  return data as ShopItem[];
}
