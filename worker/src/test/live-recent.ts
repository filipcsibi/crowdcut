/** Read-only: the latest clips, their uploads and jobs. npx tsx src/test/live-recent.ts */
import "../env.js";
import { SupabaseStore } from "../store-supabase.js";

const { db } = new SupabaseStore();
const { data: clips } = await db.from("clips").select("id, status, error, template, campaign_id, created_at").order("created_at", { ascending: false }).limit(4);
for (const c of clips ?? []) {
  console.log(`clip ${c.id} ${c.status} ${c.campaign_id} ${c.created_at}\n  error: ${c.error}`);
  const { data: footage } = await db.from("footage").select("id, status, error, duration, t_start, confidence, source_path, proxy_path").eq("clip_id", c.id);
  for (const f of footage ?? []) console.log(`  footage ${f.status} dur=${f.duration} t=${f.t_start} conf=${f.confidence} src=${f.source_path} proxy=${Boolean(f.proxy_path)}\n    error: ${f.error}`);
  const { data: jobs } = await db.from("jobs").select("kind, status, error, attempts, footage_id").or(`clip_id.eq.${c.id}${(footage ?? []).map((f) => `,footage_id.eq.${f.id}`).join("")}`);
  for (const j of jobs ?? []) console.log(`  job ${j.kind} ${j.status} attempts=${j.attempts} error: ${j.error}`);
}
const { data: ev } = await db.from("events").select("id, status, master_audio_path, duration").order("sort");
console.log(JSON.stringify(ev));
