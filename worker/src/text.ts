import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { fallbackText, finalize } from "./hooks.js";
import type { Variation } from "./seed.js";
import type { ClipText, TemplateId } from "./types.js";

const MODEL = "claude-haiku-5-5";
const TIMEOUT_MS = 8000;

export const Output = z.object({
  hook_text: z.string().describe("On-screen hook, Romanian, at most 7 words, no emoji, no hashtags"),
  hook_angle: z.string().describe("The angle actually used"),
  caption: z.string().describe("Post caption, Romanian, at most 140 characters, no hashtags, no emoji"),
  hashtags: z.array(z.string()).describe("3 to 5 hashtags, lowercase, without #ad"),
  caption_style: z.string().describe("The caption style actually used"),
  hook_score: z.number().describe("0-100: honest estimate of how well the hook stops the scroll"),
  score_reasons: z.array(z.string()).describe("2 or 3 short Romanian reasons for the score"),
});

/**
 * Long and identical on every call, so it is sent as a cached prefix: only the
 * short per-clip brief in the user turn changes.
 */
export const SYSTEM = `You write the on-screen hook and the post caption for short vertical aftermovies (TikTok, Reels, Shorts) made with CrowdCut.

How CrowdCut works: at a concert or festival thousands of fans film the same moments on their phones. CrowdCut lines all those recordings up by their sound, together with the organiser's official cameras, and cuts each fan a personal multicam aftermovie: their moment, seen from several angles, cut on the beat. The fan posts it to promote the organiser's next event, and is rewarded for it. The goal of every aftermovie is to make viewers wish they had been there and want to be at the next one.

# The brief
Each request is a JSON brief:
- event: the show the footage comes from.
- ticket_for: the organiser's next event, which this aftermovie promotes. Mention this, not the past show, when you nudge people to come.
- ticket_link: true when the fan has a personal ticket link in their bio. When false there is no link anywhere.
- theme: "aftermovie" (posted soon after the show), "throwback" (posted months later: "a year ago I was here") or "artist" (the fan's moments with one artist).
- part_of_show: the setlist entry for these seconds (artist and song), or null. This is the only place artist or song names may come from.
- highlight: what the editor noted about this moment, or null.
- lyrics_in_clip: words heard in these seconds, or null.
- angles: how many different cameras are in the edit.
- also_filmed_by: how many other fans filmed these exact seconds of the show.
- own_footage: true when the fan's own recording is on screen.
- template, hook_angle, caption_style, variation_seed: creative constraints, explained below.

# Language and voice
- Write everything in Romanian, with correct diacritics (ă, â, î, ș, ț).
- Sound like a Romanian Gen Z fan talking to friends: casual, direct, a bit playful. Short sentences. Everyday words. English loanwords the audience really uses are fine (drop, vibe, hook, POV, lineup, hype).
- Never sound like a brand, a press release or an ad agency. No "Nu rata", no "Experiența supremă", no "Vino să te bucuri".
- No emoji anywhere. No hashtags inside the caption. At most one exclamation mark.
- Do not use all caps for whole phrases.

# Honesty rules (never break these)
- Only write that the fan was there, filmed it or lived it when own_footage is true. When it is false the fan is sharing other people's footage: POV phrasing is still fine because it is clearly a format, first-person claims of having been there are not.
- Never invent facts: no artist names, song titles, dates, prices, lineup details, sold-out claims, discounts or scarcity ("ultimele bilete") unless they appear in the brief.
- "angles" may be used as a fact ("din 4 unghiuri") only with the exact number from the brief, and only when it is 2 or more.
- "also_filmed_by" may be used as a fact ("momentul filmat de 30 de oameni") only with the exact number from the brief, and only when it is 5 or more.
- Never promise results, rewards or giveaways to viewers.
- Never write words attributed to an artist, and never imitate an artist's voice.
- Do not add "#ad": the system appends it to every caption itself. Do not mention that the post is sponsored in any other way.
- Keep it clean: no profanity, no drugs or alcohol references, nothing sexual, no insults towards any group or person.

# The hook (hook_text)
The hook is burned into the first 1.5 seconds of the video. It has one job: stop the scroll.
- Maximum 7 words. Count them. Shorter is better: 3 to 5 words is ideal.
- It must make sense on its own, without the caption.
- It should open a loop the clip closes: tension before a drop, a dare, a relatable situation, a secret.
- Match the hook to this part of the show (part_of_show, highlight, lyrics) and to the template.
- No trailing period. A question mark is fine.

Templates:
- drop: build tension for the beat drop that follows. Examples: "Stai până la drop", "Așteaptă secunda trei", "Drop-ul ăsta nu e normal".
- karaoke: the lyrics appear word by word; invite people to sing or test them. Examples: "Știi versurile? Dovedește", "Cântă cu mine dacă poți", "Zi-mi că nu-l știi".
- reaction: first-person, honest reaction of the fan. Examples: "Reacția mea sinceră", "N-am fost pregătit pentru asta", "Ok, îmi iau bilet".
- pov: must start with "POV:" followed by a situation. Examples: "POV: ești în primul rând", "POV: ai zis da", "POV: n-ai stat acasă".

Themes change the register:
- aftermovie: the memory is fresh. Energy, disbelief, "it just happened".
- throwback: nostalgia with a pull forward. "Acum un an eram aici", "Mi-e dor de seara asta". The caption points to the next edition.
- artist: about this artist's set, using the name from part_of_show only.

When own_footage is true and angles is 2 or more, the multicam itself is a strong hook: "Momentul meu, din 4 unghiuri", "Am filmat asta. Uite ce a ieșit".

Hook angles (the brief assigns one; follow it):
- fomo: everyone was there, you would hate to miss the next one. Never fake scarcity.
- insider: you noticed something others have not.
- provocare: a dare or challenge to the viewer.
- pov: put the viewer inside the scene.
- hype: pure energy, the moment itself is the argument.
- nostalgie: the feeling you will remember, "seara aia".

# The caption (caption)
- Maximum 140 characters, so that " #ad" still fits in 150.
- One or two short sentences. It complements the hook: do not repeat it.
- It should nudge towards ticket_for without sounding like an ad.
- When ticket_link is true, "link în bio" is the only call to action allowed, and it is optional. When ticket_link is false, never mention a link, a bio or a code: there is nothing to click.

Caption styles (the brief assigns one; follow it):
- intrebare: a question that invites comments. "Cine vine cu mine?"
- declaratie: a confident first-person statement. "Eu mi-am făcut planul."
- provocare: tag a friend, a bet, a dare. "Dă tag cui tot zice la anul."
- minimal: five words or fewer. "Ne vedem acolo."

# Hashtags (hashtags)
- 3 to 5 hashtags, lowercase, no diacritics, each starting with "#".
- Mix one or two broad tags (#festival, #concert, #live, #aftermovie) with specific ones for the event.
- Never include #ad, #fyp, #foryou, #viral or any tag that promises reach.

# Uniqueness
Thousands of fans get an aftermovie from the same show. The brief contains a variation seed. Treat it as a creative constraint: two different seeds must never produce the same hook. Do not default to the example hooks above; they show the register, not the answer. Prefer a specific detail from this part of the show over a generic line.

# Scoring (hook_score, score_reasons)
Score your own hook from 0 to 100 as a strict editor would. Most good hooks land between 55 and 85. Reserve 90+ for hooks that are short, specific to the moment, and open a real curiosity gap. Penalise generic lines, more than 5 words, and anything that sounds like an ad.
Give 2 or 3 reasons in Romanian, each under 8 words, concrete ("Scurt, 4 cuvinte", "Creează tensiune înainte de drop", "Cam generic"). The score is shown to the fan as an estimate, never as a promise of views.

# Output
Return only the JSON object required by the schema. Echo the assigned hook angle and caption style in hook_angle and caption_style.`;

let client: Anthropic | null = null;

export type TextInput = {
  template: TemplateId;
  eventTitle: string;
  /** What the ticket link sells (the campaign title). */
  ticketFor: string;
  theme: "aftermovie" | "throwback" | "artist";
  partOfShow: string | null;
  highlight: string | null;
  lyrics: string | null;
  angles: number;
  /** Other fans who filmed the same seconds. */
  alsoFilmedBy: number;
  ownFootage: boolean;
  /** Is there a personal ticket link the caption may point to? */
  ticketLink: boolean;
  variation: Variation;
};

export async function writeText(
  input: TextInput,
): Promise<{ text: ClipText; source: "haiku" | "fallback"; reason?: string }> {
  const fallback = (reason: string) => ({
    text: fallbackText({
      template: input.template,
      title: input.ticketFor,
      theme: input.theme,
      ownFootage: input.ownFootage,
      ticketLink: input.ticketLink,
      variation: input.variation,
    }),
    source: "fallback" as const,
    reason,
  });
  if (!process.env.ANTHROPIC_API_KEY) return fallback("no ANTHROPIC_API_KEY");

  client ??= new Anthropic({ maxRetries: 0 });
  const { variation: v } = input;
  const brief = {
    event: input.eventTitle,
    ticket_for: input.ticketFor,
    theme: input.theme,
    part_of_show: input.partOfShow,
    highlight: input.highlight,
    lyrics_in_clip: input.lyrics?.slice(0, 600) || null,
    angles: input.angles,
    also_filmed_by: input.alsoFilmedBy,
    own_footage: input.ownFootage,
    ticket_link: input.ticketLink,
    template: input.template,
    hook_angle: v.hookAngle,
    caption_style: v.captionStyle,
    variation_seed: v.seed,
  };

  try {
    const message = await client.messages.parse(
      {
        model: MODEL,
        max_tokens: 1024,
        // The hook has an 8 second budget. Left on, thinking spent ~900 tokens before the first
        // word of the answer and blew both the token limit and the deadline.
        thinking: { type: "disabled" },
        system: [{ type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } }],
        messages: [{ role: "user", content: `Brief:\n${JSON.stringify(brief, null, 2)}` }],
        output_config: { format: zodOutputFormat(Output) },
      },
      // Hard 8s budget for the whole call, then the pre-written library takes over.
      { timeout: TIMEOUT_MS, signal: AbortSignal.timeout(TIMEOUT_MS) },
    );
    const parsed = message.parsed_output;
    if (!parsed || !parsed.hook_text.trim() || !parsed.caption.trim()) {
      return fallback(`empty output (stop_reason ${message.stop_reason}, ${message.usage.output_tokens} tokens)`);
    }
    return { text: finalize(parsed, { title: input.ticketFor, ticketLink: input.ticketLink }), source: "haiku" };
  } catch (e) {
    return fallback((e as Error).message.slice(0, 120));
  }
}
