/** Inserts the shop rows from supabase/seed.sql when the seed did not run: npx tsx src/test/live-seed-shop.ts */
import "../env.js";
import { SupabaseStore } from "../store-supabase.js";

const rows = [
  { id: "sticker-pack", title: "Pachet de stickere", subtitle: "Merch oficial", kind: "merch", price: 150, stock: null, coming_soon: false, sort: 1 },
  { id: "tricou", title: "Tricou oficial", subtitle: "Merch oficial · mărimea o alegi la ridicare", kind: "merch", price: 600, stock: 50, coming_soon: false, sort: 2 },
  { id: "soundcheck", title: "Acces la soundcheck", subtitle: "Experiență · locuri limitate", kind: "experience", price: 1200, stock: 10, coming_soon: false, sort: 3 },
  { id: "bilet-o-zi", title: "Bilet de o zi", subtitle: "Beach, Please! 2027", kind: "ticket", price: 2000, stock: 20, coming_soon: false, sort: 4 },
  { id: "abonament", title: "Abonament General Access", subtitle: "Beach, Please! 2027 · 5 zile", kind: "ticket", price: 6000, stock: 5, coming_soon: false, sort: 5 },
  { id: "backstage", title: "Backstage", subtitle: "Experiență · un singur loc", kind: "experience", price: 9000, stock: 1, coming_soon: false, sort: 6 },
  { id: "cash", title: "Cash în cont", subtitle: "Schimbi monedele pe bani", kind: "cash", price: 5000, stock: null, coming_soon: true, sort: 7 },
];
const { db } = new SupabaseStore();
const { error } = await db.from("shop_items").upsert(rows, { onConflict: "id", ignoreDuplicates: true });
const { count } = await db.from("shop_items").select("*", { count: "exact", head: true });
console.log(error ? `ERROR ${error.message}` : `shop_items: ${count} rows`);
