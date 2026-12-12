import { getShopItems } from "@/lib/data";
import { hasSupabase } from "@/lib/supabase";
import { Shop } from "./Shop";

export const dynamic = "force-dynamic";

export default async function ShopPage() {
  const items = await getShopItems();
  return (
    <main className="page pb-24 pt-6 md:pt-8">
      <h1 className="h-display md:text-[44px]">Shop</h1>
      <Shop items={items} live={hasSupabase} />
    </main>
  );
}
