/** Read-only: fan footage with its title. npx tsx src/test/live-titles.ts */
import "../env.js";
import { SupabaseStore } from "../store-supabase.js";
const { db } = new SupabaseStore();
const { data } = await db.from("footage").select("id, title, status, shared_consent, approved, created_at").eq("source", "fan").order("created_at", { ascending: false }).limit(5);
console.log(JSON.stringify(data, null, 1));
