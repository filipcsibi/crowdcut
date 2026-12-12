import Link from "next/link";
import { notFound } from "next/navigation";
import { getCampaign } from "@/lib/data";
import { CAMPAIGN_ARTISTS } from "@/lib/static-data";
import { hasSupabase } from "@/lib/supabase";
import { ArtistGate, ChangeArtist } from "./ArtistGate";
import { EventUpload } from "./EventUpload";

export const dynamic = "force-dynamic";

export default async function CampaignPage({
  params,
  searchParams,
}: PageProps<"/c/[id]">) {
  const { id } = await params;
  const { artist } = await searchParams;
  const campaign = await getCampaign(id);
  if (!campaign) notFound();

  const date = campaign.event.happened_on
    ? new Date(campaign.event.happened_on).toLocaleDateString("ro-RO", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : null;

  // Artist campaigns ask "which artist?" first, then run the same flow.
  const artists = CAMPAIGN_ARTISTS[campaign.id];
  const chosen = artists?.find((a) => a.id === artist) ?? null;

  const cover = chosen?.photo ?? campaign.cover_url;

  const flow = (
    <>
      <div className="flex flex-wrap items-center gap-x-6">
        <Link href="/campanii" className="label inline-flex h-11 items-center">
          Toate campaniile
        </Link>
        {chosen && <ChangeArtist campaignId={campaign.id} />}
      </div>

      <div className="mt-4 grid gap-10 md:grid-cols-[minmax(0,380px)_1fr] md:gap-16">
        <aside className="md:sticky md:top-28 md:self-start">
          <div className="relative hidden aspect-[4/5] overflow-hidden rounded-card border border-line bg-surface md:block">
            {cover && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={cover}
                alt=""
                className="absolute inset-0 h-full w-full object-cover"
              />
            )}
          </div>
          <p className="label md:mt-8">
            {chosen ? campaign.title : (campaign.subtitle ?? "Campanie")}
          </p>
          <h1 className="h-display mt-3 md:text-[40px]">
            {chosen ? chosen.name : campaign.title}
          </h1>
          <p className="mt-3 text-muted">
            Filmări de la {campaign.event.title}
            {[campaign.event.venue, date].filter(Boolean).length > 0 &&
              ` · ${[campaign.event.venue, date].filter(Boolean).join(", ")}`}
          </p>
          {campaign.reward_copy && (
            <span className="chip mt-5">{campaign.reward_copy}</span>
          )}
        </aside>

        <div className="min-w-0 md:max-w-[560px]">
          <EventUpload
            campaignId={campaign.id}
            eventTitle={campaign.event.title}
            // In static-data mode there is no event state to warn about.
            eventPending={hasSupabase && campaign.event.status !== "ready"}
          />
        </div>
      </div>
    </>
  );

  return (
    <main className="page pb-24 pt-6 md:pt-12">
      {artists ? (
        <ArtistGate
          campaignId={campaign.id}
          artists={artists}
          initial={chosen?.id ?? null}
        >
          {flow}
        </ArtistGate>
      ) : (
        flow
      )}
    </main>
  );
}
