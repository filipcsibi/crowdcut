/** Read-only check of the real database: npx tsx src/test/live-db.ts */
import "../env.js";
import { SupabaseStore } from "../store-supabase.js";

const { db } = new SupabaseStore();
for (const table of ["events", "campaigns", "shop_items", "creators", "clips", "footage", "jobs", "leaderboard"]) {
  const { data, error, status } = await db.from(table).select("*").limit(50);
  console.log(table.padEnd(11), error ? `ERROR ${status} ${JSON.stringify(error)}` : `${data?.length} rows`);
}
const { data: buckets, error } = await db.storage.listBuckets();
console.log("buckets    ", error ? `ERROR ${error.message}` : (buckets ?? []).map((b) => `${b.name}${b.public ? " (public)" : ""}`).join(", "));
const { error: claimError } = await db.rpc("claim_job");
console.log("claim_job  ", claimError ? `ERROR ${claimError.message}` : "ok");
