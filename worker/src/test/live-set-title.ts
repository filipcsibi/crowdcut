/** Sets the title of one fan footage row. npx tsx src/test/live-set-title.ts <footage-id> <title> */
import "../env.js";
import { SupabaseStore } from "../store-supabase.js";
const [id, ...rest] = process.argv.slice(2);
const { db } = new SupabaseStore();
const { data, error } = await db.from("footage").update({ title: rest.join(" ") }).eq("id", id).select("id, title");
console.log(error ? `ERROR ${error.message}` : JSON.stringify(data));
