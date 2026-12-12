/**
 * Organiser CLI. Run once per recording:
 *
 *   npm run event -- <event-id> <file> --master [--setlist setlist.json] [--lyrics lyrics.txt]
 *                                               [--starts-at 2026-07-10T21:30:00+03:00] [--no-ai]
 *       The master recording (video, or audio only). Defines the show's timeline.
 *
 *   npm run event -- <event-id> <file> --camera stage-left
 *       Another official camera. It is placed on the timeline by its sound.
 *
 * setlist.json: [{"id":"s1","label":"Artist - Piesa","artist":"Artist","song":"Piesa","start":0,"end":215}]
 * The files stay on your machine: only the audio, the fingerprint and 720x1280 proxies are uploaded.
 */
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { ingestCamera, ingestMaster } from "./event-ingest.js";
import { SupabaseStore } from "./store-supabase.js";
import type { Segment } from "./types.js";

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(name);
const value = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const VALUE_FLAGS = ["--camera", "--setlist", "--lyrics", "--starts-at"];
const positional = args.filter((a, i) => !a.startsWith("--") && !VALUE_FLAGS.includes(args[i - 1]));
const [eventId, fileArg] = positional;

if (!eventId || !fileArg || (!flag("--master") && !value("--camera"))) {
  console.error("Usage: npm run event -- <event-id> <file> --master [--setlist f.json] [--lyrics f.txt] [--starts-at ISO] [--no-ai]");
  console.error("       npm run event -- <event-id> <file> --camera <name>");
  process.exit(1);
}
const cwd = process.env.INIT_CWD ?? process.cwd();
const file = resolve(cwd, fileArg);
const log = (m: string) => console.log(`  ${m}`);

async function main() {
  const store = new SupabaseStore();
  const event = await store.getEvent(eventId); // fails early when the id is wrong
  console.log(`${event.title}: ${fileArg}`);

  if (flag("--master")) {
    const setlist = value("--setlist");
    const lyrics = value("--lyrics");
    await ingestMaster(store, eventId, file, {
      noAi: flag("--no-ai"),
      segments: setlist ? (JSON.parse(await readFile(resolve(cwd, setlist), "utf8")) as Segment[]) : undefined,
      correctedLyrics: lyrics ? await readFile(resolve(cwd, lyrics), "utf8") : undefined,
      startsAt: value("--starts-at"),
      camera: value("--camera"),
      log,
    });
    console.log("Master ingested. Fans can upload now.");
  } else {
    await ingestCamera(store, eventId, file, { camera: value("--camera")!, log });
    console.log("Camera added.");
  }
}

main().catch((e) => {
  console.error(e.message ?? e);
  process.exit(1);
});
