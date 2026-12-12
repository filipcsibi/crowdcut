import { NextResponse } from "next/server";
import { z } from "zod";
import { CodeSchema } from "@/lib/creators";
import { hasSupabaseAdmin, supabaseAdmin } from "@/lib/supabase";

const Body = z.object({
  code: CodeSchema,
  secret: z.string().uuid(),
  itemId: z.string().min(1).max(64),
});

const KNOWN = [
  "not_enough_coins",
  "out_of_stock",
  "coming_soon",
  "item_not_found",
];

/** Spend coins on a shop item. Only the browser that created the creator can do it. */
export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  if (!hasSupabaseAdmin)
    return NextResponse.json({ error: "demo" }, { status: 503 });

  const db = supabaseAdmin();
  const { data: creator } = await db
    .from("creators")
    .select("id, secret")
    .eq("code", parsed.data.code)
    .maybeSingle();
  if (!creator || creator.secret !== parsed.data.secret) {
    return NextResponse.json({ error: "not_owner" }, { status: 403 });
  }

  // redeem_item() checks balance and stock and records the redemption in one transaction.
  const { data, error } = await db.rpc("redeem_item", {
    p_creator: creator.id,
    p_item: parsed.data.itemId,
  });
  if (error) {
    const code = KNOWN.find((k) => error.message.includes(k));
    return NextResponse.json(
      { error: code ?? "failed" },
      { status: code ? 409 : 500 },
    );
  }
  return NextResponse.json({ ok: true, redemptionId: data });
}
