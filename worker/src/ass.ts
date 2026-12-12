import type { TemplateId, Word } from "./types.js";

const LIME = "&H4FF476&"; // brand green #76F44F in ASS BGR order
const WHITE = "&HF2F5F5&";
const HOOK_SECONDS = 1.5;
export const END_CARD_SECONDS = 1.8;

function ts(seconds: number) {
  const s = Math.max(0, seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rest = (s % 60).toFixed(2).padStart(5, "0");
  return `${h}:${String(m).padStart(2, "0")}:${rest}`;
}

function esc(text: string) {
  return text.replace(/[{}\\]/g, "").replace(/\s+/g, " ").trim();
}

/** Groups of up to `max` words, broken on pauses and sentence ends. */
function groupWords(words: Word[], max: number): Word[][] {
  const groups: Word[][] = [];
  let current: Word[] = [];
  for (const word of words) {
    const prev = current[current.length - 1];
    if (prev && (current.length >= max || word.s - prev.e > 0.6 || /[.!?,;:]$/.test(prev.w))) {
      groups.push(current);
      current = [];
    }
    current.push(word);
  }
  if (current.length) groups.push(current);
  return groups;
}

/**
 * One ASS file carries every overlay: the hook in the first 1.5s, word-by-word
 * karaoke captions, and the end card with the creator code.
 */
export function buildAss(input: {
  template: TemplateId;
  hookText: string;
  /** End card: big lime line and the small line under it. */
  endTitle: string;
  endSub: string;
  duration: number;
  /** Word timings relative to the start of the final clip. */
  words: Word[];
  /** Big captions in the lower third instead of dead centre. */
  captionsLow?: boolean;
  /** Most words on screen at once. Default 3. */
  maxWords?: number;
  /** Small corner labels saying whose camera is on screen. */
  credits?: { start: number; end: number; text: string }[];
}): string {
  const { template, duration } = input;
  const karaokeBig = template === "karaoke";
  const endStart = duration - END_CARD_SECONDS;

  const header = `[Script Info]
ScriptType: v4.00+
PlayResX: 720
PlayResY: 1280
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Hook,Space Grotesk,${template === "pov" ? 60 : 68},${WHITE},${WHITE},&H0B0A0A&,&H00000000,-1,0,0,0,100,100,-1,0,1,5,0,${template === "pov" ? 7 : 8},56,56,${template === "reaction" ? 240 : 170},1
Style: Kara,Space Grotesk,${karaokeBig ? 124 : 54},${WHITE},${WHITE},&H0B0A0A&,&H00000000,-1,0,0,0,100,100,-1,0,1,${karaokeBig ? 0 : 4},0,${karaokeBig && !input.captionsLow ? 5 : 2},48,48,${karaokeBig ? (input.captionsLow ? 330 : 0) : 250},1
Style: Credit,Space Grotesk,30,${WHITE},${WHITE},&H0B0A0A&,&H00000000,-1,0,0,0,100,100,1,0,1,3,0,1,28,28,44,1
Style: End,Space Grotesk,92,${LIME},${LIME},&H0B0A0A&,&H00000000,-1,0,0,0,100,100,-2,0,1,0,0,5,40,40,0,1
Style: EndSmall,Space Grotesk,34,${WHITE},${WHITE},&H0B0A0A&,&H00000000,-1,0,0,0,100,100,2,0,1,0,0,5,40,40,0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text`;

  const events: string[] = [];
  const line = (layer: number, start: number, end: number, style: string, text: string) =>
    events.push(`Dialogue: ${layer},${ts(start)},${ts(end)},${style},,0,0,0,,${text}`);

  // Hook: on screen from the first frame, gone by 1.5s. Formats without an on-screen
  // hook pass an empty string.
  const hasHook = input.hookText.trim().length > 0;
  if (hasHook) line(2, 0, HOOK_SECONDS, "Hook", `{\\fad(0,200)}${esc(input.hookText)}`);

  // Karaoke: the group stays up, the word being sung turns lime.
  const visible = input.words.filter((w) => w.s >= (karaokeBig || !hasHook ? 0 : HOOK_SECONDS - 0.2) && w.e <= endStart);
  const groups = groupWords(visible, input.maxWords ?? 3);
  groups.forEach((group, g) => {
    const nextGroupStart = groups[g + 1]?.[0].s ?? endStart;
    group.forEach((word, i) => {
      const next = group[i + 1];
      const end = next ? next.s : Math.min(word.e + 0.25, nextGroupStart, endStart);
      if (end <= word.s) return;
      const text = group
        .map((w, j) => {
          // Big centred captions are set in capitals, without punctuation.
          const t = karaokeBig ? esc(w.w).toUpperCase().replace(/[.,!?;:"„”]/g, "") : esc(w.w);
          return j === i ? `{\\c${LIME}}${t}{\\c${WHITE}}` : t;
        })
        .join(" ");
      line(1, word.s, end, "Kara", text);
    });
  });

  for (const c of input.credits ?? []) {
    const to = Math.min(c.end, endStart);
    if (to - c.start >= 0.4) line(1, c.start, to, "Credit", esc(c.text));
  }

  // End card: flat dark panel, the code in lime.
  line(3, endStart, duration, "End", `{\\an7\\pos(0,0)\\fad(200,0)\\bord0\\shad0\\c&H0B0A0A&\\1a&H14&\\p1}m 0 0 l 720 0 720 1280 0 1280{\\p0}`);
  // Shrink long titles (handles) so they always fit the 720px frame.
  const title = esc(input.endTitle);
  const scale = Math.min(100, Math.round((11 / Math.max(11, title.length)) * 100));
  line(4, endStart, duration, "End", `{\\pos(360,610)\\fad(200,0)\\fscx${scale}\\fscy${scale}}${title}`);
  line(4, endStart, duration, "EndSmall", `{\\pos(360,712)\\fad(200,0)}${esc(input.endSub)}`);

  return `${header}\n${events.join("\n")}\n`;
}
