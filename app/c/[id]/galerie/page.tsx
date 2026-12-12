import Link from "next/link";
import { notFound } from "next/navigation";
import { GalleryGrid } from "@/components/GalleryGrid";
import { getCampaign } from "@/lib/data";
import { getGallery } from "@/lib/gallery";

export const dynamic = "force-dynamic";

export default async function CampaignGalleryPage({
  params,
}: PageProps<"/c/[id]/galerie">) {
  const { id } = await params;
  const campaign = await getCampaign(id);
  if (!campaign) notFound();
  const items = await getGallery(campaign.event_id);

  return (
    <main className="page pb-24 pt-6 md:pt-8">
      <Link href={`/c/${id}`} className="label inline-flex h-11 items-center">
        Înapoi la {campaign.title}
      </Link>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-x-8 gap-y-2">
        <h1 className="h-display md:text-[44px]">Alege din galerie</h1>
        <p className="pb-1 text-muted md:pb-2">
          Filmări de la {campaign.event.title}, împărțite de alți fani
        </p>
      </div>
      <GalleryGrid items={items} selectFor={id} />
    </main>
  );
}
