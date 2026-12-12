/** Put a render back in the queue (failed, or to re-render with new settings): npx tsx src/test/live-requeue.ts <clip-id> */
import "../env.js";
import { SupabaseStore } from "../store-supabase.js";

const id = process.argv[2];
const { db } = new SupabaseStore();
const a = await db.from("clips").update({ status: "queued", error: null }).eq("id", id).select("id");
const b = await db.from("jobs").update({ status: "queued", error: null, attempts: 0 }).eq("clip_id", id).eq("kind", "render").select("id");
console.log(`clip requeued: ${a.data?.length ?? 0}, job requeued: ${b.data?.length ?? 0}`, a.error?.message ?? "", b.error?.message ?? "");
