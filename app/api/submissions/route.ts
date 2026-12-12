import { NextResponse } from "next/server";
import { z } from "zod";
import { makeCode } from "@/lib/code";
import { creatorFromRequest } from "@/lib/auth-server";
import { CodeSchema, HandleSchema } from "@/lib/creators";
import { getCampaign } from "@/lib/data";
import { makeDemoId } from "@/lib/demo";
import { hasSupabaseAdmin, supabaseAdmin } from "@/lib/supabase";
import {
  MAX_FILES,
  MAX_UPLOAD_MB,
  VIDEO_EXTENSIONS,
} from "@/lib/upload-limits";

const Body = z.object({
  campaignId: z.string().min(1).max(64),
  template: z.enum(["drop", "karaoke", "reaction", "pov"]).default("karaoke"),
  /** Colour look of the simple format. */
  look: z
    .enum(["mono", "cinematic", "retro", "vibrant", "fire"])
    .default("cinematic"),
  /** Where the footage comes from: only the fan's uploads, only the gallery, or both. */
  mode: z.enum(["own", "mix", "gallery"]).default("mix"),
  /** Gallery clips picked by hand. */
  picks: z.array(z.string().uuid()).max(8).default([]),
  /** Only used in static-data mode, where there are no accounts. */
  handle: HandleSchema.optional(),
  code: CodeSchema.optional(),
  /** What the fan filmed at the show. Empty = cut me a clip from everyone else's footage. */
  files: z
    .array(
      z.object({
        name: z.string().min(1).max(200),
        size: z.number().int().positive(),
        /** Artist or short title, typed by the fan. Shown and searched in the gallery. */
        title: z.string().trim().max(80).optional(),
      }),
    )
    .max(MAX_FILES),
  /** "It is my footage." Required as soon as there is a file. */
  rights: z.boolean(),
  /** "Other fans' aftermovies and the organiser may use it." Optional. */
  share: z.boolean(),
});

const extOf = (name: string) => name.split(".").pop()?.toLowerCase() ?? "";

/**
 * Step 1 of an aftermovie: register the clip and hand back one signed upload
 * URL per file. Files go straight from the phone to Supabase Storage.
 */
export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  const { campaignId, template, look, mode, handle, code, rights, share } =
    parsed.data;
  // "Only the gallery" means exactly that: nothing is uploaded.
  const files = mode === "gallery" ? [] : parsed.data.files;
  if (mode === "own" && files.length === 0)
    return NextResponse.json({ error: "own_needs_files" }, { status: 400 });

  // The fire template needs several clips to cut between.
  if (
    look === "fire" &&
    (mode === "own" ? files.length : files.length + parsed.data.picks.length) <
      3 &&
    (mode === "own" || parsed.data.picks.length > 0)
  )
    return NextResponse.json(
      {
        error:
          "Roșu-foc are nevoie de cel puțin 3 filmări. Urcă mai multe sau alege din galerie.",
      },
      { status: 400 },
    );
  if (files.length > 0 && !rights)
    return NextResponse.json({ error: "rights_required" }, { status: 400 });
  if (files.some((f) => !VIDEO_EXTENSIONS.includes(extOf(f.name)))) {
    return NextResponse.json({ error: "bad_type" }, { status: 400 });
  }
  if (files.some((f) => f.size > MAX_UPLOAD_MB * 1024 * 1024)) {
    return NextResponse.json({ error: "too_big" }, { status: 400 });
  }

  const campaign = await getCampaign(campaignId);
  if (!campaign)
    return NextResponse.json({ error: "campaign_not_found" }, { status: 404 });

  // Static-data mode: nothing is uploaded, the clip page simulates the run.
  if (!hasSupabaseAdmin) {
    const demoCode = code ?? makeCode();
    return NextResponse.json({
      clipId: makeDemoId(template, demoCode, files.length),
      creator: { handle: handle ?? "demo", code: demoCode },
      uploads: [],
      demo: true,
    });
  }

  // With a database, clips belong to an account.
  const creator = await creatorFromRequest(req);
  if (!creator)
    return NextResponse.json({ error: "not_signed_in" }, { status: 401 });

  const db = supabaseAdmin();
  try {
    // n = how many aftermovies this fan already has here. Feeds the uniqueness seed.
    const { count } = await db
      .from("clips")
      .select("id", { count: "exact", head: true })
      .eq("creator_id", creator.id)
      .eq("campaign_id", campaignId);

    // Keep only picks that really are shared footage of this event.
    let picks: string[] = [];
    if (mode !== "own" && parsed.data.picks.length) {
      const { data: ok } = await db
        .from("footage")
        .select("id")
        .in("id", parsed.data.picks)
        .eq("event_id", campaign.event_id)
        .eq("approved", true);
      picks = (ok ?? []).map((r) => r.id);
    }

    const { data: clip, error: clipError } = await db
      .from("clips")
      .insert({
        creator_id: creator.id,
        campaign_id: campaignId,
        template,
        format: look === "fire" ? "fire" : "simple",
        look,
        source_mode: mode,
        picks,
        n: count ?? 0,
        status: files.length ? "uploading" : "queued",
      })
      .select("id")
      .single();
    if (clipError || !clip) throw new Error(clipError?.message);

    const uploads: { footageId: string; path: string; token: string }[] = [];
    for (const file of files) {
      const { data: row, error } = await db
        .from("footage")
        .insert({
          event_id: campaign.event_id,
          creator_id: creator.id,
          source: "fan",
          clip_id: clip.id,
          shared_consent: share,
          title: file.title || null,
          status: "uploading",
        })
        .select("id")
        .single();
      if (error || !row) throw new Error(error?.message);
      const path = `${campaign.event_id}/${row.id}.${extOf(file.name)}`;
      const { data: signed, error: signError } = await db.storage
        .from("uploads")
        .createSignedUploadUrl(path);
      if (signError || !signed)
        throw new Error(signError?.message ?? "sign failed");
      await db.from("footage").update({ source_path: path }).eq("id", row.id);
      uploads.push({
        footageId: row.id,
        path: signed.path,
        token: signed.token,
      });
    }

    // No footage of their own: go straight to the edit.
    if (files.length === 0) {
      const { error } = await db
        .from("jobs")
        .insert({ kind: "render", clip_id: clip.id });
      if (error) throw new Error(error.message);
    }

    return NextResponse.json({
      clipId: clip.id,
      creator: {
        handle: creator.handle,
        code: creator.code,
        secret: creator.secret,
      },
      uploads,
      demo: false,
    });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
