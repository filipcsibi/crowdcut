/**
 * The templates a fan can pick. Rendered by the worker (worker/src/looks.ts and
 * worker/src/templates); `css` only approximates the colour for the picker.
 */
export const LOOKS = [
  {
    id: "fire",
    name: "Roșu-foc",
    blurb:
      "Intro strobe cu versuri, apoi cadre lungi în roșu și final în buclă",
    tag: "Nou",
    css: "grayscale(1) sepia(1) saturate(6) hue-rotate(-42deg) contrast(1.25) brightness(0.72)",
  },
  {
    id: "cinematic",
    name: "Cinematic",
    blurb: "Benzi negre, culori de film · subtitrări cuvânt cu cuvânt",
    tag: null,
    css: "contrast(1.12) saturate(1.1) hue-rotate(-6deg)",
  },
  {
    id: "mono",
    name: "Alb-negru",
    blurb: "Contrast tare, granulație fină · subtitrări cuvânt cu cuvânt",
    tag: null,
    css: "grayscale(1) contrast(1.2)",
  },
  {
    id: "retro",
    name: "Retro",
    blurb: "Cald și șters, ca pe casetă · subtitrări cuvânt cu cuvânt",
    tag: null,
    css: "sepia(0.45) saturate(0.85) contrast(1.04) brightness(1.06)",
  },
  {
    id: "vibrant",
    name: "Vibrant",
    blurb: "Culori tari, lumini care sar · subtitrări cuvânt cu cuvânt",
    tag: null,
    css: "saturate(1.6) contrast(1.1)",
  },
] as const;

export type LookId = (typeof LOOKS)[number]["id"];
