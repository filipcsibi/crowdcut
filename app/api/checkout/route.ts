import { NextResponse } from "next/server";
import { appUrl } from "@/lib/code";
import { getCreatorCampaign } from "@/lib/data";
import { TICKET_LINKS } from "@/lib/features";
import { hasStripe, stripe } from "@/lib/stripe";
import { hasSupabaseAdmin, supabaseAdmin } from "@/lib/supabase";

/** Plain form POST from /r/[code] -> 303 to Stripe Checkout (test mode). */
export async function POST(req: Request) {
  if (!TICKET_LINKS)
    return NextResponse.json({ error: "disabled" }, { status: 404 });
  const form = await req.formData().catch(() => null);
  const code = String(form?.get("code") ?? "").toUpperCase();
  const base = appUrl(req);
  if (!/^[A-Z0-9]{6}$/.test(code))
    return NextResponse.redirect(`${base}/`, 303);

  if (!hasStripe || !hasSupabaseAdmin) {
    return NextResponse.redirect(`${base}/r/${code}?stare=neconfigurat`, 303);
  }

  const db = supabaseAdmin();
  const { data: creator } = await db
    .from("creators")
    .select("id")
    .eq("code", code)
    .maybeSingle();
  if (!creator) return NextResponse.redirect(`${base}/`, 303);

  // Attribute the sale to the creator's latest finished clip.
  const { data: clip } = await db
    .from("clips")
    .select("id")
    .eq("creator_id", creator.id)
    .eq("status", "ready")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  // The ticket is the one of the campaign the creator's latest aftermovie promotes.
  const campaign = await getCreatorCampaign(creator.id);
  if (!campaign) return NextResponse.redirect(`${base}/`, 303);

  const session = await stripe().checkout.sessions.create({
    mode: "payment",
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: "ron",
          unit_amount: campaign.ticket_price_bani,
          product_data: {
            name: campaign.ticket_name,
            ...(campaign.ticket_description
              ? { description: campaign.ticket_description }
              : {}),
          },
        },
      },
    ],
    client_reference_id: code,
    metadata: {
      creator_id: creator.id,
      clip_id: clip?.id ?? "",
      campaign_id: campaign.id,
      code,
    },
    success_url: `${base}/r/${code}?stare=platit`,
    cancel_url: `${base}/r/${code}`,
  });

  return NextResponse.redirect(session.url!, 303);
}
