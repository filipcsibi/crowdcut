import { PHOTOS } from "./photos";
import type { Campaign, ShopItem, TemplateId } from "./types";

/**
 * Seed campaigns. The same rows live in supabase/seed.sql. Used as a fallback
 * when Supabase is not configured so the routes work with static data.
 */
const event = (
  id: string,
  title: string,
  venue: string | null,
  happened_on: string,
) => ({
  id,
  title,
  venue,
  happened_on,
  status: "draft" as const,
  duration: null,
});

export const STATIC_CAMPAIGNS: Campaign[] = [
  {
    id: "beach-please-2027",
    event_id: "beach-please-2026",
    title: "Beach, Please! 2027",
    subtitle: "Aftermovie-ul tău din 2026",
    theme: "aftermovie",
    cover_url: PHOTOS.stageTall.url,
    reward_copy: "Backstage pentru top 3",
    ticket_name: "Beach, Please! 2027 · General Access",
    ticket_description: "Abonament 5 zile · Costinești",
    ticket_price_bani: 59900,
    event: event(
      "beach-please-2026",
      "Beach, Please! 2026",
      "Costinești",
      "2026-07-10",
    ),
  },
  {
    id: "artisti",
    event_id: "global-live",
    title: "Artiști live",
    subtitle: "Momentele tale cu artistul preferat",
    theme: "aftermovie",
    cover_url: PHOTOS.phones.url,
    reward_copy: "Merch semnat",
    ticket_name: "Global Records Live · Acces general",
    ticket_description: "O seară · București",
    ticket_price_bani: 14900,
    event: event(
      "global-live",
      "Global Records Live",
      "București",
      "2026-10-03",
    ),
  },
  {
    id: "hackstage",
    event_id: "hackstage",
    title: "Hackstage",
    subtitle: "Demo live: filmezi acum, primești clipul",
    theme: "aftermovie",
    cover_url: PHOTOS.stageWide.url,
    reward_copy: "Demo live",
    ticket_name: "Hackstage · Acces general",
    ticket_description: "Ediția următoare",
    ticket_price_bani: 9900,
    event: event("hackstage", "Hackstage 2026", null, "2026-12-12"),
  },
];

export type Artist = {
  id: string;
  name: string;
  /** One line under the name */
  blurb: string;
  photo: string;
};

/**
 * Campaigns that start with "which artist?". Keyed by campaign id. The names are
 * placeholders until the organiser sends the real line-up, and the pictures are
 * generic live-music stock: none of them shows the artist.
 */
export const CAMPAIGN_ARTISTS: Record<string, Artist[]> = {
  artisti: [
    {
      id: "inna",
      name: "INNA",
      blurb: "Dance · headliner",
      photo: PHOTOS.stageTall.url,
    },
    {
      id: "irina-rimes",
      name: "Irina Rimes",
      blurb: "Pop · live band",
      photo: PHOTOS.phones.url,
    },
    {
      id: "stef-costea",
      name: "Stef Costea",
      blurb: "Live",
      photo: PHOTOS.stageWide.url,
    },
  ],
};

export const TEMPLATES: { id: TemplateId; name: string; blurb: string }[] = [
  { id: "drop", name: "Drop-ul", blurb: "Momentul în care explodează tot" },
  {
    id: "karaoke",
    name: "Versuri karaoke",
    blurb: "Cuvânt cu cuvânt, pe beat",
  },
  { id: "reaction", name: "Reacția mea", blurb: "Hook scris ca de tine" },
  { id: "pov", name: "POV", blurb: "Ești acolo, în primul rând" },
];

/** Same rows as supabase/seed.sql. Prizes are placeholders: the organiser decides the real ones. */
export const STATIC_SHOP: ShopItem[] = [
  {
    id: "sticker-pack",
    title: "Pachet de stickere",
    subtitle: "Merch oficial",
    kind: "merch",
    price: 150,
    stock: null,
    coming_soon: false,
  },
  {
    id: "tricou",
    title: "Tricou oficial",
    subtitle: "Merch oficial · mărimea o alegi la ridicare",
    kind: "merch",
    price: 600,
    stock: 50,
    coming_soon: false,
  },
  {
    id: "soundcheck",
    title: "Acces la soundcheck",
    subtitle: "Experiență · locuri limitate",
    kind: "experience",
    price: 1200,
    stock: 10,
    coming_soon: false,
  },
  {
    id: "bilet-o-zi",
    title: "Bilet de o zi",
    subtitle: "Beach, Please! 2027",
    kind: "ticket",
    price: 2000,
    stock: 20,
    coming_soon: false,
  },
  {
    id: "abonament",
    title: "Abonament General Access",
    subtitle: "Beach, Please! 2027 · 5 zile",
    kind: "ticket",
    price: 6000,
    stock: 5,
    coming_soon: false,
  },
  {
    id: "backstage",
    title: "Backstage",
    subtitle: "Experiență · un singur loc",
    kind: "experience",
    price: 9000,
    stock: 1,
    coming_soon: false,
  },
  {
    id: "cash",
    title: "Cash în cont",
    subtitle: "Schimbi monedele pe bani",
    kind: "cash",
    price: 5000,
    stock: null,
    coming_soon: true,
  },
];
