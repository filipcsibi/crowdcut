import Link from "next/link";
import { notFound } from "next/navigation";
import { getCampaign } from "@/lib/data";
import { TemplateGrid } from "./TemplateGrid";

export const dynamic = "force-dynamic";

export default async function TemplatesPage({
  params,
}: PageProps<"/c/[id]/template-uri">) {
  const { id } = await params;
  const campaign = await getCampaign(id);
  if (!campaign) notFound();

  return (
    <main className="page pb-24 pt-6 md:pt-8">
      <Link href={`/c/${id}`} className="label inline-flex h-11 items-center">
        Înapoi la {campaign.title}
      </Link>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-x-8 gap-y-2">
        <h1 className="h-display md:text-[44px]">Template-uri</h1>
        <p className="pb-1 text-muted md:pb-2">
          Alege cum arată clipul tău. Vin și altele.
        </p>
      </div>
      <TemplateGrid campaignId={id} />
    </main>
  );
}
