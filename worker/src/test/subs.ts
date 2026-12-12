/** Render 4 seconds with the centred subtitles, to judge them by eye: npx tsx src/test/subs.ts <video> <out.mp4> */
import { composeMulticam } from "../compose.js";
import { buildAss } from "../ass.js";
import { blurFill } from "../ff.js";
import { lookFilter } from "../looks.js";
const [src, out] = process.argv.slice(2);
const proxy = out.replace(".mp4", "-p.mp4");
await blurFill(src, 0, 4, proxy, { crf: 24 });
const words = [["seara", 0.2], ["asta", 0.9], ["nu", 1.6], ["dormim", 2.2]].map(([w, s]) => ({ w: w as string, s: s as number, e: (s as number) + 0.5 }));
await composeMulticam({ shots: [{ path: proxy, seek: 0, duration: 4 }], audio: { path: proxy, seek: 0 }, outPath: out, look: lookFilter("vibrant"),
  ass: buildAss({ template: "karaoke", hookText: "", endTitle: "", endSub: "", words, maxWords: 2, duration: 4 } as any) });
