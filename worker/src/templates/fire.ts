/**
 * Template "Roșu-foc": a concert aftermovie in three acts.
 *
 *   1. Intro strobe (about 3 s): very short shots, one per sung word, the picture
 *      and the lyric flickering between normal and near-black.
 *   2. The show: long hard-cut shots of about four beats, no text, no effects.
 *      Each shot starts dark and ends bright, and the cut jumps back into the dark.
 *      Some shots run in slow motion; the first one pushes in slowly.
 *   3. Outro: the last shot fades to black and the lyric returns word by word,
 *      so the clip loops into its own first word.
 *
 * The grade is near-monochrome red-orange with lifted red blacks and a glow.
 * The sound is one continuous piece of music: never sped up, never pitched.
 */
import { createHash } from "node:crypto";
import type { Word } from "../types.js";

export const FIRE_SECONDS = 20.3;
const INTRO = 2.9;
const OUTRO = 2.2; // fade + words on black
const FADE = 0.5;
const LUMA_RATE = 4;
/** The template lives on variety: below this many clips it is refused. */
export const FIRE_MIN_CLIPS = 3;
export const FIRE_TOO_FEW = "Roșu-foc are nevoie de cel puțin 3 filmări. Urcă mai multe sau alege din galerie.";

export type FireSource = {
  id: string;
  duration: number;
  /** Brightness over time, LUMA_RATE values per second (see ff.lumaCurve). */
  luma: number[];
};

export type FireShot = { sourceId: string; seek: number; duration: number; speed?: number; pushIn?: number };

export type FirePlan = {
  shots: FireShot[];
  duration: number;
  introEnd: number;
  fadeStart: number;
  /** Words shown on screen: only the intro and the outro have text. */
  text: Word[];
};

/** Red-orange grade: everything pushed to red/orange/yellow, blacks lifted to dark red, glow on the lights. */
export const FIRE_LOOK = [
  "hue=s=0.45",
  "curves=r='0/0.08 0.45/0.62 1/1':g='0/0 0.5/0.3 1/0.93':b='0/0 0.5/0.07 1/0.55'",
  "eq=contrast=1.14:saturation=1.25",
  // Bloom: a blurred copy screened back over the picture.
  "split[cc_fa][cc_fb];[cc_fb]gblur=sigma=21[cc_fg];[cc_fa][cc_fg]blend=all_mode=screen:all_opacity=0.28",
].join(",");

/**
 * The strobe: during the intro one frame in three drops to near-black and now and
 * then one flares up. Applied after the text is drawn, so the lyric flickers too.
 */
export function fireStrobe(introEnd: number): string {
  const t = introEnd.toFixed(3);
  const dark = `if(lt(t\\,${t})*lt(mod(n\\,3)\\,1)\\,-0.85\\,0)`;
  // Gamma, not brightness, for the flare: it burns the lights out and leaves the blacks red.
  const flare = `if(lt(t\\,${t})*eq(mod(n\\,7)\\,4)\\,1.9\\,1)`;
  // Red and green only: together they burn towards yellow-white, where plain gamma went purple.
  return `eq=eval=frame:brightness='${dark}':gamma_r='${flare}':gamma_g='${flare}'`;
}

/** Lyric text: one lowercase word at a time, small, yellow, dead centre, no outline, no animation. */
export function buildFireAss(words: Word[]): string {
  const ts = (s: number) => {
    const v = Math.max(0, s);
    return `${Math.floor(v / 3600)}:${String(Math.floor((v % 3600) / 60)).padStart(2, "0")}:${(v % 60).toFixed(2).padStart(5, "0")}`;
  };
  const header = `[Script Info]
ScriptType: v4.00+
PlayResX: 720
PlayResY: 1280
WrapStyle: 2
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Lyric,Inter,38,&H001BF6FF,&H001BF6FF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,5,40,40,0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text`;
  const lines = words.map(
    (w) => `Dialogue: 0,${ts(w.s)},${ts(w.e)},Lyric,,0,0,0,,${w.w.toLowerCase().replace(/[{}\\]/g, "").trim()}`,
  );
  return `${header}\n${lines.join("\n")}\n`;
}

function prng(seed: string) {
  const bytes = createHash("sha256").update(`fire:${seed}`).digest();
  let i = 0;
  return () => bytes.readUInt16BE((i++ * 2) % 30) / 65536;
}

/** Where in a clip a window of `len` seconds starts dark and ends bright. */
function darkToBright(src: FireSource, len: number, taken: [number, number][], rand: () => number): number {
  const max = src.duration - len - 0.1;
  if (max <= 0) return 0;
  const at = (t: number) => src.luma[Math.min(src.luma.length - 1, Math.max(0, Math.round(t * LUMA_RATE)))] ?? 0;
  let best = 0;
  let bestScore = -Infinity;
  for (let t = 0; t <= max; t += 0.25) {
    const rise = (at(t + len) + at(t + len * 0.75)) / 2 - (at(t) + at(t + len * 0.25)) / 2;
    // Do not show the same seconds twice.
    const overlap = taken.reduce((sum, [a, b]) => sum + Math.max(0, Math.min(b, t + len) - Math.max(a, t)), 0);
    const score = rise - overlap * 60 + rand() * 4;
    if (score > bestScore) {
      bestScore = score;
      best = t;
    }
  }
  return best;
}

export function planFire(input: {
  sources: FireSource[];
  /** Beat times relative to the start of the music. */
  beats: number[];
  /** Sung words relative to the start of the music. May be empty. */
  words: Word[];
  /** How much music is available. */
  available: number;
  seed: string;
}): FirePlan {
  const rand = prng(input.seed);
  const sources = input.sources.filter((s) => s.duration >= 1);
  if (sources.length === 0) throw new Error("Filmările sunt prea scurte ca să iasă un clip din ele.");

  const duration = Math.min(FIRE_SECONDS, input.available);
  const short = duration < 12;
  const outro = short ? 1.4 : OUTRO;
  const fadeStart = duration - outro;

  // The intro ends on the beat nearest to 2.9 s, so act two starts in time.
  const targetIntro = short ? Math.min(2, duration * 0.2) : INTRO;
  const nearBeat = input.beats.filter((b) => Math.abs(b - targetIntro) <= 0.3).sort((a, b) => Math.abs(a - targetIntro) - Math.abs(b - targetIntro))[0];
  const introEnd = nearBeat ?? targetIntro;

  const taken = new Map<string, [number, number][]>();
  const mark = (id: string, from: number, len: number) => taken.set(id, [...(taken.get(id) ?? []), [from, from + len]]);
  let turn = Math.floor(rand() * sources.length);
  let last = "";
  const next = (need: number) => {
    for (let k = 0; k < sources.length; k++) {
      const s = sources[(turn + k) % sources.length];
      if (s.duration >= need + 0.2 && (s.id !== last || sources.length === 1)) {
        turn = (turn + k + 1) % sources.length;
        last = s.id;
        return s;
      }
    }
    return [...sources].sort((a, b) => b.duration - a.duration)[0];
  };

  const shots: FireShot[] = [];

  // --- Act 1: one shot per sung word (or a nervous 0.4 s rhythm when there are no words) ---
  const introWords = input.words.filter((w) => w.s < introEnd - 0.1);
  let cuts = [0];
  for (const w of introWords) if (w.s - cuts[cuts.length - 1] >= 0.22) cuts.push(w.s);
  if (cuts.length < 4) {
    cuts = [];
    for (let t = 0; t < introEnd - 0.2; t += 0.41) cuts.push(t);
  }
  cuts.push(introEnd);
  for (let i = 0; i + 1 < cuts.length; i++) {
    const len = cuts[i + 1] - cuts[i];
    const src = next(len);
    // Anywhere in the clip: the intro is about variety, not about one moment.
    const seek = Math.max(0, rand() * Math.max(0, src.duration - len - 0.2));
    mark(src.id, seek, len);
    shots.push({ sourceId: src.id, seek, duration: len });
  }

  // --- Act 2: long shots, about four beats each, dark to bright ---
  const inAct = input.beats.filter((b) => b > introEnd + 0.2 && b < fadeStart - 0.6);
  const act: number[] = [introEnd];
  let b = -1;
  while (true) {
    b += 3 + Math.floor(rand() * 3); // 3, 4 or 5 beats
    if (b >= inAct.length) break;
    if (inAct[b] - act[act.length - 1] >= 1.2) act.push(inAct[b]);
  }
  if (act.length < 2) for (let t = introEnd + 2; t < fadeStart - 1; t += 2) act.push(t); // no beat grid
  // The last shot runs into the fade and stays under it.
  const actEnd = fadeStart + FADE;
  if (actEnd - act[act.length - 1] < 1.2 && act.length > 1) act.pop();
  act.push(actEnd);

  for (let i = 0; i + 1 < act.length; i++) {
    const len = act[i + 1] - act[i];
    // Slow motion on the second to fourth shots, where the reference lets the fire rise slowly.
    const slow = !short && i >= 1 && i <= 3;
    const speed = slow ? 0.5 : 1;
    const need = len * speed;
    const src = next(need);
    const usable = Math.min(need, Math.max(0.5, src.duration - 0.2));
    const seek = darkToBright(src, usable, taken.get(src.id) ?? [], rand);
    mark(src.id, seek, usable);
    shots.push({
      sourceId: src.id,
      seek,
      duration: len,
      ...(slow ? { speed: usable / len } : {}),
      ...(i === 0 ? { pushIn: 1.08 } : {}),
    });
  }

  // --- Act 3: the lyric comes back on black ---
  const outroWords = input.words.filter((w) => w.s >= fadeStart + FADE - 0.05 && w.e <= duration + 0.05);
  const text = [...introWords, ...outroWords].map((w) => ({ w: w.w, s: Math.max(0, w.s), e: Math.min(duration, w.e) })).filter((w) => w.e - w.s >= 0.08);

  return { shots, duration, introEnd, fadeStart, text };
}
