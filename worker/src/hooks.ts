import type { Variation } from "./seed.js";
import type { ClipText, TemplateId } from "./types.js";

/**
 * Pre-written hook library. Used when Haiku is slow (8s timeout), fails, or
 * there is no API key. Every hook is at most 7 words.
 */
const HOOKS: Record<TemplateId, string[]> = {
  drop: [
    "Stai până la drop",
    "Drop-ul ăsta nu e normal",
    "Așteaptă secunda trei",
    "Aici a explodat tot",
    "Dă volumul la maxim acum",
    "Momentul pentru care am venit",
  ],
  karaoke: [
    "Știi versurile? Dovedește",
    "Cântă cu mine dacă poți",
    "Versul ăsta e despre tine",
    "Toată lumea știa refrenul ăsta",
    "Zi-mi că nu-l știi",
    "Refrenul verii, pe repeat",
  ],
  reaction: [
    "Reacția mea sinceră",
    "N-am fost pregătit pentru asta",
    "Am văzut asta și gata",
    "Deci asta se întâmplă acolo",
    "Mi s-a făcut pielea de găină",
    "Ok, îmi iau bilet",
  ],
  pov: [
    "POV: ești în primul rând",
    "POV: vara ta arată așa",
    "POV: ai zis da",
    "POV: n-ai stat acasă",
    "POV: momentul filmat de toți",
    "POV: cea mai bună decizie",
  ],
};

/** Only used when the fan's own footage is in the edit: these say "I was there". */
const OWN_FOOTAGE_HOOKS = [
  "Momentul meu, din toate unghiurile",
  "Am filmat asta. Uite ce a ieșit",
  "Eu eram fix acolo",
  "Filmarea mea, montată cu a voastră",
  "Așa s-a văzut de la mine",
];

const THROWBACK_HOOKS = [
  "Acum un an eram aici",
  "Un an de la seara asta",
  "Mi-e dor de momentul ăsta",
  "Anul trecut, fix aici",
];

const CAPTIONS: Record<Variation["captionStyle"], string[]> = {
  intrebare: [
    "Cine vine cu mine la {title}?",
    "Tu unde ești când se întâmplă asta la {title}?",
    "Mai are cineva chef de {title}?",
  ],
  declaratie: [
    "Eu mi-am făcut planul: {title}. Link în bio.",
    "Planul e simplu: {title}.",
    "Nu ratez {title}. Punct.",
  ],
  provocare: [
    "Dă tag cui trebuie să vină la {title}.",
    "Pariu că nu reziști fără bilet după asta?",
    "Trimite-i asta celui care zice mereu la anul.",
  ],
  minimal: ["{title}. Atât.", "Ne vedem acolo.", "Link în bio."],
};

export function fallbackText(input: {
  template: TemplateId;
  /** What the ticket is for: goes in the caption. */
  title: string;
  theme: "aftermovie" | "throwback" | "artist";
  ownFootage: boolean;
  /** false = there is no link to point at: captions must not say "link în bio". */
  ticketLink: boolean;
  variation: Variation;
}): ClipText {
  const { variation: v } = input;
  let hooks = HOOKS[input.template];
  if (input.theme === "throwback") hooks = THROWBACK_HOOKS;
  else if (input.ownFootage && v.pick % 3 === 0) hooks = OWN_FOOTAGE_HOOKS;
  const captions = CAPTIONS[v.captionStyle];
  return finalize(
    {
      hook_text: hooks[v.pick % hooks.length],
      hook_angle: v.hookAngle,
      caption: captions[(v.pick >>> 8) % captions.length].replace("{title}", input.title),
      hashtags: [],
      caption_style: v.captionStyle,
      hook_score: null,
      score_reasons: [],
    },
    { title: input.title, ticketLink: input.ticketLink },
  );
}

/**
 * Hard guarantees, whatever wrote the text: 7 words, 150 chars, no emoji, and
 * "#ad" on every caption: fans are rewarded (coins, prizes) for posting.
 */
export function finalize(text: ClipText, opts: { title: string; ticketLink: boolean }): ClipText {
  const { title } = opts;
  const hook = text.hook_text.replace(/\s+/g, " ").trim().split(" ").slice(0, 7).join(" ");

  const AD = " #ad";
  let caption = text.caption
    .replace(/#\S+/g, "") // hashtags live in their own field
    .replace(/\p{Extended_Pictographic}/gu, "") // no emoji
    .replace(/\s+/g, " ")
    .trim();
  if (!opts.ticketLink) {
    // No link exists: a caption pointing at one would send people nowhere.
    caption = caption.replace(/[,.]?\s*link(ul)? (e )?[îi]n bio\.?/gi, "").trim();
    if (caption.length < 3) caption = `Ne vedem la ${title}.`;
    else if (!/[.!?…]$/.test(caption)) caption += ".";
  }
  if (caption.length > 150 - AD.length) {
    caption = caption.slice(0, 150 - AD.length - 1).replace(/\s+\S*$/, "").trimEnd() + "…";
  }
  caption += AD;

  const slug = (s: string) => s.toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g, "");
  const tags = new Set<string>();
  const fromTitle = "#" + slug(title);
  if (fromTitle.length > 3) tags.add(fromTitle);
  for (const raw of text.hashtags) {
    const tag = "#" + slug(raw);
    if (tag.length > 2 && tag !== "#ad" && tags.size < 6) tags.add(tag);
  }
  if (tags.size < 3) for (const t of ["#aftermovie", "#live", "#concert"]) if (tags.size < 4) tags.add(t);

  return {
    ...text,
    hook_text: hook,
    caption,
    hashtags: [...tags],
    hook_score: text.hook_score === null ? null : Math.max(0, Math.min(100, Math.round(text.hook_score))),
    score_reasons: text.score_reasons.slice(0, 3),
  };
}
