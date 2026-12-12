/** Deletes one creator (and their login, clips and stored renders). Run on request only: npx tsx src/test/live-delete-creator.ts <handle> */
import "../env.js";
import { SupabaseStore } from "../store-supabase.js";

const handle = process.argv[2];
const store = new SupabaseStore();
const { db } = store;
const { data: found } = await db.from("creators").select("id, handle, code, points, user_id").ilike("handle", handle.replace(/[\\%_]/g, "\\$&"));
console.log(`matches for "${handle}":`, (found ?? []).map((c) => `@${c.handle} (${c.code}, ${c.points} monede, ${c.user_id ? "cu login" : "fără login"})`));
if (found?.length !== 1) {
  console.log("Expected exactly one match: nothing deleted.");
  process.exit(0);
}
const creator = found[0];
const { data: clips } = await db.from("clips").select("id").eq("creator_id", creator.id);
const { data: footage } = await db.from("footage").select("id, proxy_path").eq("creator_id", creator.id);
await store.remove("clips", [
  ...(clips ?? []).flatMap((c) => [`renders/${c.id}.mp4`, `renders/${c.id}.jpg`]),
  ...(footage ?? []).map((f) => `thumbs/${f.id}.jpg`),
]);
await store.remove("footage", (footage ?? []).map((f) => f.proxy_path).filter(Boolean));
// With a login: deleting it removes the profile and everything hanging off it. Without: delete the profile.
const result = creator.user_id ? await db.auth.admin.deleteUser(creator.user_id) : await db.from("creators").delete().eq("id", creator.id);
console.log(result.error ? `ERROR ${result.error.message}` : `deleted @${creator.handle}: ${clips?.length ?? 0} clips, ${footage?.length ?? 0} footage`);
const { count: left } = await db.from("creators").select("id", { count: "exact", head: true });
const { count: clipsLeft } = await db.from("clips").select("id", { count: "exact", head: true });
console.log(`creators left: ${left} | clips left: ${clipsLeft}`);
