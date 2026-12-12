import { notFound } from "next/navigation";
import { getCreatorByCode, getCreatorCampaign } from "@/lib/data";
import { TICKET_LINKS } from "@/lib/features";
import { formatRon } from "@/lib/stripe";
import { hasSupabase } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export default async function TicketPage({
  params,
  searchParams,
}: PageProps<"/r/[code]">) {
  const { code: raw } = await params;
  const { stare } = await searchParams;
  // Personal ticket links are switched off for now (lib/features.ts).
  if (!TICKET_LINKS) notFound();
  const code = raw.toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(code)) notFound();

  const creator = await getCreatorByCode(code);
  if (hasSupabase && !creator) notFound();
  // The ticket is the one of the campaign this creator's latest aftermovie promotes.
  const campaign = await getCreatorCampaign(creator?.id ?? null);
  if (!campaign) notFound();
  const [ticketTitle, ticketTier] = campaign.ticket_name.split(" · ");

  if (stare === "platit") {
    return (
      <main className="mx-auto flex w-full max-w-[520px] flex-1 flex-col justify-center px-5 pb-16 pt-6">
        <p className="label">Plată de test confirmată</p>
        <h1 className="h-display mt-4 animate-in">Ne vedem acolo.</h1>
        <p className="mt-4 text-muted">
          {creator
            ? `@${creator.handle} tocmai a primit 500 de puncte datorită ție.`
            : "Biletul e al tău."}
        </p>
        <p className="mt-8 text-[13px] text-muted">
          Demo de hackathon: plata a fost în modul test Stripe, nu s-a emis
          niciun bilet real.
        </p>
      </main>
    );
  }

  return (
    <main className="mx-auto flex w-full max-w-[520px] flex-1 flex-col px-5 pb-16 pt-6 md:justify-center">
      <div className="flex h-11 items-center justify-between">
        <span className="font-display text-[17px] font-semibold tracking-tight">
          Crowd<span className="text-accent">Cut</span>
        </span>
        <span className="pill-alert">Mod test</span>
      </div>

      <p className="label mt-10">
        {creator ? `Recomandat de @${creator.handle}` : "Bilet"}
      </p>
      <h1 className="h-display mt-3">{ticketTitle}</h1>

      <section className="card mt-10 p-5">
        <p className="label">{ticketTier ?? "Bilet"}</p>
        <p className="mt-3">{campaign.ticket_description}</p>
        <div className="mt-8 flex items-baseline justify-between border-t border-line pt-5">
          <span className="text-muted">Total</span>
          <span className="num text-[32px] font-semibold">
            {formatRon(campaign.ticket_price_bani)}
          </span>
        </div>
      </section>

      <p className="mt-4 text-[13px] text-muted">Cod creator: {code}</p>

      <div className="cta-spacer" />
      <form action="/api/checkout" method="post" className="cta-bar">
        <div className="mx-auto max-w-[440px] md:max-w-none">
          <p className="mb-3 text-center text-[13px] text-muted">
            {stare === "neconfigurat"
              ? "Checkout-ul nu e conectat încă. Lipsesc cheile Stripe de test."
              : "Plată de test prin Stripe. Nu se iau bani reali."}
          </p>
          <input type="hidden" name="code" value={code} />
          <button type="submit" className="btn-primary">
            Ia bilet
          </button>
        </div>
      </form>
    </main>
  );
}
