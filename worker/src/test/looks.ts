/**
 * Render the same seconds of one video in every look, to compare them by eye:
 *   npx tsx src/test/looks.ts <video> <out-dir>
 * Uses made-up word timings so the subtitle style shows too.
 */
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildAss } from "../ass.js";
import { composeMulticam } from "../compose.js";
import { blurFill, probeDuration } from "../ff.js";
import { LOOKS, type LookId } from "../looks.js";

const [src, outDir] = process.argv.slice(2);
if (!src || !outDir) {
  console.error("Usage: npx tsx src/test/looks.ts <video> <out-dir>");
  process.exit(1);
}
const dir = await mkdtemp(join(tmpdir(), "cc-looks-"));
await mkdir(outDir, { recursive: true });
try {
  const dur = Math.min(await probeDuration(src), 20);
  const proxy = join(dir, "proxy.mp4");
  await blurFill(src, 0, dur, proxy, { crf: 25 });
  const duration = Math.min(8, dur);
  const line = "asta e seara pe care n-o să o uit niciodată".split(" ");
  const words = line.map((w, i) => ({ w, s: 0.4 + i * 0.55, e: 0.4 + i * 0.55 + 0.45 }));
  for (const look of Object.keys(LOOKS) as LookId[]) {
    const out = join(outDir, `${look}.mp4`);
    const t = Date.now();
    await composeMulticam({
      shots: [{ path: proxy, seek: 0, duration }],
      audio: { path: proxy, seek: 0 },
      outPath: out,
      look: LOOKS[look].filter,
      ass: buildAss({ template: "karaoke", hookText: "", endTitle: "Beach, Please! 2027", endSub: "@fan", duration, words, captionsLow: true }),
    });
    console.log(`${look.padEnd(10)} ${((Date.now() - t) / 1000).toFixed(1)}s -> ${out}`);
  }
} finally {
  await rm(dir, { recursive: true, force: true });
}
