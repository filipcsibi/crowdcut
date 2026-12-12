import { GalleryGrid } from "@/components/GalleryGrid";
import { getGallery } from "@/lib/gallery";

export const dynamic = "force-dynamic";

export default async function GalleryPage() {
  const items = await getGallery();
  return (
    <main className="page pb-24 pt-6 md:pt-8">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-2">
        <h1 className="h-display md:text-[44px]">Galerie</h1>
        <p className="pb-1 text-muted md:pb-2">
          {items.length
            ? `${items.length} filmări împărțite de fani`
            : "Filmările pe care fanii aleg să le împartă"}
        </p>
      </div>
      <GalleryGrid items={items} />
    </main>
  );
}
