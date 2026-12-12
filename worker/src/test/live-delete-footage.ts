/** Deletes every fan-uploaded footage row and its stored files. Run on request only. */
import "../env.js";
import { SupabaseStore } from "../store-supabase.js";

const store = new SupabaseStore();
const { db } = store;
const { data: rows } = await db.from("footage").select("id, proxy_path, source_path, title, creator:creators(handle)").eq("source", "fan");
console.log(`found ${rows?.length ?? 0} fan footage rows`);
for (const r of rows ?? []) console.log(" -", r.id, (r.creator as unknown as { handle: string } | null)?.handle, r.title ?? "(fără titlu)");
if (rows?.length) {
  await store.remove("footage", rows.map((r) => r.proxy_path).filter(Boolean));
  await store.remove("uploads", rows.map((r) => r.source_path).filter(Boolean));
  await store.remove("clips", rows.map((r) => `thumbs/${r.id}.jpg`));
  const { error } = await db.from("footage").delete().in("id", rows.map((r) => r.id));
  console.log(error ? `ERROR ${error.message}` : "deleted");
}
const { count } = await db.from("footage").select("id", { count: "exact", head: true }).eq("source", "fan");
const { count: clips } = await db.from("clips").select("id", { count: "exact", head: true });
console.log(`fan footage left: ${count} | aftermovies still there: ${clips}`);
