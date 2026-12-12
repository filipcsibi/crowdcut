import { NextResponse } from "next/server";
import { TICKET_LINKS } from "@/lib/features";
import { hasStripe, stripe } from "@/lib/stripe";
import { supabaseAdmin } from "@/lib/supabase";

export async function POST(req: Request) {
  if (!TICKET_LINKS)
    return NextResponse.json({ error: "disabled" }, { status: 404 });
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const signature = req.headers.get("stripe-signature");
  if (!hasStripe || !secret || !signature) {
    return NextResponse.json({ error: "not_configured" }, { status: 400 });
  }

  let event;
  try {
    event = await stripe().webhooks.constructEventAsync(
      await req.text(),
      signature,
      secret,
    );
  } catch {
    return NextResponse.json({ error: "bad_signature" }, { status: 400 });
  }

  if (event.type === "checkout.session.completed") {
    const session = event.data.object;
    const creatorId = session.metadata?.creator_id;
    if (creatorId && session.payment_status === "paid") {
      const db = supabaseAdmin();
      // stripe_session_id is unique: Stripe retries become no-ops.
      const { error } = await db.from("sales").upsert(
        {
          creator_id: creatorId,
          clip_id: session.metadata?.clip_id || null,
          campaign_id: session.metadata?.campaign_id || null,
          amount: session.amount_total ?? 0,
          stripe_session_id: session.id,
        },
        { onConflict: "stripe_session_id", ignoreDuplicates: true },
      );
      if (error)
        return NextResponse.json({ error: error.message }, { status: 500 });
      const { error: rpcError } = await db.rpc("recompute_creator", {
        p_creator: creatorId,
      });
      if (rpcError)
        return NextResponse.json({ error: rpcError.message }, { status: 500 });
    }
  }

  return NextResponse.json({ received: true });
}
