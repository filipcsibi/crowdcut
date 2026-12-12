import { NextResponse } from "next/server";
import { z } from "zod";
import { CodeSchema } from "@/lib/creators";
import { hasSupabaseAdmin, supabaseAdmin } from "@/lib/supabase";

const Body = z.object({
  code: CodeSchema,
  secret: z.string().uuid().optional(),
});

/**
 * A creator's coins. The balance is public (it is on the leaderboard anyway).
 * What they redeemed is only returned to the browser that owns the creator.
 */
export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  if (!hasSupabaseAdmin) {
    return NextResponse.json({
      demo: true,
      handle: null,
      earned: 0,
      spent: 0,
      balance: 0,
      simulated: false,
      owner: false,
      redemptions: [],
    });
  }

  const db = supabaseAdmin();
  const { data: creator } = await db
    .from("creators")
    .select("id, handle, points, secret")
    .eq("code", parsed.data.code)
    .maybeSingle();
  if (!creator)
    return NextResponse.json({ error: "not_found" }, { status: 404 });

  const [{ data: redemptions }, { count: simulated }] = await Promise.all([
    db
      .from("redemptions")
      .select("id, price, status, created_at, item:shop_items(title)")
      .eq("creator_id", creator.id)
      .neq("status", "cancelled")
      .order("created_at", { ascending: false }),
    db
      .from("clips")
      .select("id", { count: "exact", head: true })
      .eq("creator_id", creator.id)
      .eq("views_simulated", true),
  ]);
  const spent = (redemptions ?? []).reduce((sum, r) => sum + r.price, 0);
  const owner =
    Boolean(parsed.data.secret) && parsed.data.secret === creator.secret;

  return NextResponse.json(
    {
      demo: false,
      handle: creator.handle,
      earned: creator.points,
      spent,
      balance: creator.points - spent,
      // Coins from views come from the simulator in this build: say so wherever the number shows.
      simulated: (simulated ?? 0) > 0,
      owner,
      redemptions: owner
        ? (redemptions ?? []).map((r) => ({
            id: r.id,
            price: r.price,
            status: r.status,
            created_at: r.created_at,
            title: (r.item as unknown as { title: string } | null)?.title ?? "",
          }))
        : [],
    },
    { headers: { "cache-control": "no-store" } },
  );
}
