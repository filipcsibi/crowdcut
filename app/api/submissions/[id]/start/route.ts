import { NextResponse } from "next/server";
import { z } from "zod";
import { hasSupabaseAdmin, supabaseAdmin } from "@/lib/supabase";

const Body = z.object({ uploaded: z.array(z.string().uuid()).max(10) });

/** Step 2: the uploads finished (or some failed). Queue the audio sync for each file. */
export async function POST(
  req: Request,
  ctx: RouteContext<"/api/submissions/[id]/start">,
) {
  const { id } = await ctx.params;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success || !hasSupabaseAdmin || !/^[0-9a-f-]{36}$/.test(id)) {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }
  const db = supabaseAdmin();

  // Only a clip that is still 'uploading' can be started: a double tap queues nothing twice.
  const { data: clip } = await db
    .from("clips")
    .update({ status: "syncing" })
    .eq("id", id)
    .eq("status", "uploading")
    .select("id")
    .maybeSingle();
  if (!clip) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const { data: rows } = await db
    .from("footage")
    .select("id")
    .eq("clip_id", id)
    .eq("status", "uploading");
  const ok = (rows ?? [])
    .map((r) => r.id)
    .filter((fid) => parsed.data.uploaded.includes(fid));
  const lost = (rows ?? []).map((r) => r.id).filter((fid) => !ok.includes(fid));

  if (lost.length) {
    await db
      .from("footage")
      .update({ status: "failed", error: "Fișierul nu a ajuns la noi." })
      .in("id", lost);
  }
  if (ok.length) {
    await db.from("footage").update({ status: "queued" }).in("id", ok);
    const { error } = await db
      .from("jobs")
      .insert(ok.map((fid) => ({ kind: "ingest", footage_id: fid })));
    if (error)
      return NextResponse.json({ error: error.message }, { status: 500 });
  } else {
    // Every upload failed: still cut a clip from the rest of the show.
    await db.from("clips").update({ status: "queued" }).eq("id", id);
    await db.from("jobs").insert({ kind: "render", clip_id: id });
  }
  return NextResponse.json({ ok: true, queued: ok.length });
}
