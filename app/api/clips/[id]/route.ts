import { NextResponse } from "next/server";
import { DEMO_TEXT, demoStatus, parseDemoId } from "@/lib/demo";
import { hasSupabaseAdmin, supabaseAdmin } from "@/lib/supabase";

export async function GET(_req: Request, ctx: RouteContext<"/api/clips/[id]">) {
  const { id } = await ctx.params;

  const demo = parseDemoId(id);
  if (demo) {
    const status = demoStatus(demo.startedAt);
    const text = DEMO_TEXT[demo.template];
    const synced = status !== "syncing";
    return NextResponse.json({
      id,
      demo: true,
      status,
      code: demo.code,
      template: demo.template,
      footage: Array.from({ length: demo.files }, () => ({
        status: synced ? "synced" : "processing",
      })),
      ...(status === "ready"
        ? {
            video_url: "/demo/clip.mp4",
            hook_text: text.hook,
            caption: `${text.caption} #ad`,
            hashtags: ["#beachplease2027", "#aftermovie", "#live"],
            hook_score: null,
            angle_count: 4,
            crowd_count: 23,
            solo: false,
            credits: ["carla", "dan"],
          }
        : {}),
    });
  }

  if (!hasSupabaseAdmin || !/^[0-9a-f-]{36}$/.test(id)) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const db = supabaseAdmin();
  const { data, error } = await db
    .from("clips")
    .select(
      "id, status, template, hook_text, caption, hashtags, hook_score, score_reasons, video_url, angle_count, crowd_count, solo, segment_label, error, creator_id, creators(code), campaigns(title, event:events(status))",
    )
    .eq("id", id)
    .maybeSingle();
  if (error)
    return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const { creators, campaigns, creator_id, ...clip } =
    data as unknown as Record<string, unknown> & {
      creator_id: string;
      creators: { code: string } | null;
      campaigns: { title: string; event: { status: string } | null } | null;
    };

  // How the fan's own uploads did in the audio sync. Statuses only: nothing else about footage is public.
  const { data: footage } = await db
    .from("footage")
    .select("status")
    .eq("clip_id", id);

  // On-screen credits: the other fans whose footage is in this aftermovie.
  let credits: string[] = [];
  if (clip.status === "ready") {
    const { data: sources } = await db
      .from("clip_sources")
      .select("creator_id, creator:creators(handle)")
      .eq("clip_id", id)
      .not("creator_id", "is", null)
      .neq("creator_id", creator_id);
    credits = [
      ...new Set(
        ((sources ?? []) as unknown as { creator: { handle: string } | null }[])
          .map((s) => s.creator?.handle)
          .filter((h): h is string => Boolean(h)),
      ),
    ];
  }

  return NextResponse.json(
    {
      ...clip,
      demo: false,
      code: creators?.code,
      campaign_title: campaigns?.title ?? null,
      // false while the organiser has not uploaded the official recording: nothing can be synced yet
      event_ready: campaigns?.event?.status === "ready",
      footage: footage ?? [],
      credits,
    },
    { headers: { "cache-control": "no-store" } },
  );
}
