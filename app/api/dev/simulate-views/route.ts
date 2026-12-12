import { randomInt } from "node:crypto";
import { NextResponse } from "next/server";
import { simulatorEnabled } from "@/lib/simulator";
import { hasSupabaseAdmin, supabaseAdmin } from "@/lib/supabase";

/**
 * DEV ONLY. Views are not tracked for real in this build. This adds fake views
 * and flags the clip with views_simulated so the UI shows a SIMULARE badge.
 */
export async function POST(req: Request) {
  if (!simulatorEnabled || !hasSupabaseAdmin)
    return NextResponse.json({ error: "disabled" }, { status: 404 });

  const body = (await req.json().catch(() => null)) as { code?: string } | null;
  const code = String(body?.code ?? "").toUpperCase();
  const db = supabaseAdmin();
  const { data: creator } = await db
    .from("creators")
    .select("id")
    .eq("code", code)
    .maybeSingle();
  if (!creator)
    return NextResponse.json({ error: "not_found" }, { status: 404 });

  const { data: clips } = await db
    .from("clips")
    .select("id, views")
    .eq("creator_id", creator.id)
    .eq("status", "ready");
  for (const clip of clips ?? []) {
    await db
      .from("clips")
      .update({
        views: clip.views + randomInt(800, 6000),
        views_simulated: true,
      })
      .eq("id", clip.id);
  }
  await db.rpc("recompute_creator", { p_creator: creator.id });
  return NextResponse.json({ updated: clips?.length ?? 0 });
}
