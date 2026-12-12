import "server-only";
import { hasSupabaseAdmin, supabaseAdmin } from "./supabase";

export type GalleryItem = {
  id: string;
  /** Artist or short title the fan typed at upload. */
  title: string | null;
  thumb_url: string | null;
  duration: number | null;
  /** Seconds into the show, when the clip could be placed there. */
  t_start: number | null;
  event_id: string;
  event_title: string;
  handle: string | null;
};

/**
 * Footage fans agreed to share (and the organiser has not taken out). Only a
 * thumbnail and the handle leave the server: the videos themselves stay in the
 * private bucket.
 */
export async function getGallery(eventId?: string): Promise<GalleryItem[]> {
  if (!hasSupabaseAdmin) return [];
  let query = supabaseAdmin()
    .from("footage")
    .select(
      "id, title, thumb_url, duration, t_start, event_id, created_at, creator:creators(handle), event:events(title)",
    )
    .eq("source", "fan")
    .eq("approved", true)
    .not("proxy_path", "is", null)
    .order("created_at", { ascending: false })
    .limit(300);
  if (eventId) query = query.eq("event_id", eventId);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  type Row = Omit<GalleryItem, "event_title" | "handle"> & {
    creator: { handle: string } | null;
    event: { title: string } | null;
  };
  return ((data ?? []) as unknown as Row[]).map(
    ({ creator, event, ...row }) => ({
      id: row.id,
      title: row.title,
      thumb_url: row.thumb_url,
      duration: row.duration,
      t_start: row.t_start,
      event_id: row.event_id,
      event_title: event?.title ?? "",
      handle: creator?.handle ?? null,
    }),
  );
}
