import Link from "next/link";
import { notFound } from "next/navigation";
import { getCampaign } from "@/lib/data";
import { hasSupabase } from "@/lib/supabase";
import { EventUpload } from "./EventUpload";

export const dynamic = "force-dynamic";

export default async function CampaignPage({ params }: PageProps<"/c/[id]">) {
  const { id } = await params;
  const campaign = await getCampaign(id);
  if (!campaign) notFound();

  const date = campaign.event.happened_on
    ? new Date(campaign.event.happened_on).toLocaleDateString("ro-RO", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : null;

  return (
    <main className="page pb-24 pt-6 md:pt-12">
      <Link href="/campanii" className="label inline-flex h-11 items-center">
        Toate campaniile
      </Link>

      <div className="mt-4 grid gap-10 md:grid-cols-[minmax(0,380px)_1fr] md:gap-16">
        <aside className="md:sticky md:top-28 md:self-start">
          <div className="relative hidden aspect-[4/5] overflow-hidden rounded-card border border-line bg-surface md:block">
            {campaign.cover_url && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={campaign.cover_url}
                alt=""
                className="absolute inset-0 h-full w-full object-cover"
              />
            )}
          </div>
          <p className="label md:mt-8">{campaign.subtitle ?? "Campanie"}</p>
          <h1 className="h-display mt-3 md:text-[40px]">{campaign.title}</h1>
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
    </main>
  );
}
