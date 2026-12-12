/** Applies the campaign set from supabase/seed.sql to the live database: npx tsx src/test/live-seed-campaigns.ts */
import "../env.js";
import { SupabaseStore } from "../store-supabase.js";

const { db } = new SupabaseStore();
const show = (label: string, error: { message: string } | null) => console.log(label, error ? `ERROR ${error.message}` : "ok");

show("event hackstage", (await db.from("events").upsert({ id: "hackstage", title: "Hackstage 2026", subtitle: "Hackathon", happened_on: "2026-12-12", sort: 3 }, { onConflict: "id" })).error);
show("campaigns", (await db.from("campaigns").upsert([
  { id: "beach-please-2027", event_id: "beach-please-2026", title: "Beach, Please! 2027", subtitle: "Aftermovie-ul tău din 2026", theme: "aftermovie", cover_url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8f/Reggae_2_Jungle_Beach_stage%2C_Beats_for_Love_2019_02.jpg/960px-Reggae_2_Jungle_Beach_stage%2C_Beats_for_Love_2019_02.jpg", reward_copy: "Backstage pentru top 3", ticket_name: "Beach, Please! 2027 · General Access", ticket_description: "Abonament 5 zile · Costinești", ticket_price_bani: 59900, sort: 1, active: true },
  { id: "artisti", event_id: "global-live", title: "Artiști live", subtitle: "Momentele tale cu artistul preferat", theme: "aftermovie", cover_url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/92/DSC_6203_Concert_night_through_phone_screens_-_capturing_the_moment_one_photo_at_a_time.jpg/960px-DSC_6203_Concert_night_through_phone_screens_-_capturing_the_moment_one_photo_at_a_time.jpg", reward_copy: "Merch semnat", ticket_name: "Global Records Live · Acces general", ticket_description: "O seară · București", ticket_price_bani: 14900, sort: 2, active: true },
  { id: "hackstage", event_id: "hackstage", title: "Hackstage", subtitle: "Demo live: filmezi acum, primești clipul", theme: "aftermovie", cover_url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/ca/Reggae_2_Jungle_Beach_stage%2C_Beats_for_Love_2019_01.jpg/960px-Reggae_2_Jungle_Beach_stage%2C_Beats_for_Love_2019_01.jpg", reward_copy: "Demo live", ticket_name: "Hackstage · Acces general", ticket_description: "Ediția următoare", ticket_price_bani: 9900, sort: 3, active: true },
], { onConflict: "id" })).error);
// The two older demo campaigns are hidden, not deleted: clips may point at them.
show("hide old", (await db.from("campaigns").update({ active: false }).in("id", ["lineup-reveal", "global-live"])).error);
const { data } = await db.from("campaigns").select("id, title, active").order("sort");
console.log(JSON.stringify(data));
