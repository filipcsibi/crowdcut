import { NextResponse } from "next/server";
import { z } from "zod";
import { orgAuthorized } from "@/lib/org";
import { hasSupabaseAdmin, supabaseAdmin } from "@/lib/supabase";

const Body = z.object({ approved: z.boolean() });

/** Organiser moderation: may this fan clip appear in other people's aftermovies? */
export async function POST(
  req: Request,
  ctx: RouteContext<"/api/org/footage/[id]">,
) {
  if (!(await orgAuthorized()))
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id } = await ctx.params;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success || !hasSupabaseAdmin || !/^[0-9a-f-]{36}$/.test(id)) {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }
  const db = supabaseAdmin();
  const { data: footage } = await db
    .from("footage")
    .select("id, source, shared_consent, status")
    .eq("id", id)
    .maybeSingle();
  if (!footage || footage.source !== "fan")
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  // The organiser can take footage out, but can never override a fan who did not agree to share.
  if (
    parsed.data.approved &&
    (!footage.shared_consent || footage.status !== "synced")
  ) {
    return NextResponse.json({ error: "no_consent" }, { status: 409 });
  }
  const { error } = await db
    .from("footage")
    .update({ approved: parsed.data.approved })
    .eq("id", id);
  if (error)
    return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, approved: parsed.data.approved });
}
