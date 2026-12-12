/** One real Haiku call with the key from .env.local: npx tsx src/test/live-text.ts */
import "../env.js";
import { variation } from "../seed.js";
import { writeText } from "../text.js";

const t0 = Date.now();
const r = await writeText({
  template: "drop",
  eventTitle: "Beach, Please! 2026",
  ticketFor: "Beach, Please! 2027",
  theme: "aftermovie",
  partOfShow: null,
  highlight: "Drop-ul intră și toată plaja sare odată",
  lyrics: null,
  angles: 4,
  alsoFilmedBy: 23,
  ownFootage: true,
  ticketLink: false,
  variation: variation("live-check", "beach-please-2027", 0),
});
console.log(JSON.stringify({ ms: Date.now() - t0, source: r.source, reason: r.reason, ...r.text }, null, 2));
