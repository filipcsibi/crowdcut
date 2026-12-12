import type { Level } from "./types";

export const POINTS = {
  perHundredViews: 1,
  viewCapPerClip: 300,
  perTicket: 500,
  firstClip: 50,
  /** Every aftermovie after the first. */
  perExtraClip: 20,
  extraClipCap: 200,
  /** Your footage appears in another fan's aftermovie. */
  perFeature: 25,
  featureCap: 250,
} as const;

export function clipViewPoints(views: number) {
  return Math.min(
    POINTS.viewCapPerClip,
    Math.floor(views / 100) * POINTS.perHundredViews,
  );
}

export function totalPoints(clipViews: number[], tickets: number) {
  const views = clipViews.reduce((sum, v) => sum + clipViewPoints(v), 0);
  return (
    views +
    tickets * POINTS.perTicket +
    (clipViews.length > 0 ? POINTS.firstClip : 0)
  );
}

/** Keep in sync with recompute_creator() in supabase/migrations. */
export const LEVELS: {
  level: Level;
  minPoints: number;
  minTickets: number;
  reward: string;
}[] = [
  {
    level: "Bronze",
    minPoints: 0,
    minTickets: 0,
    reward: "Intri în clasament",
  },
  {
    level: "Silver",
    minPoints: 300,
    minTickets: 0,
    reward: "Insignă Silver pe profil",
  },
  {
    level: "Gold",
    minPoints: 1000,
    minTickets: 0,
    reward: "Insignă Gold pe profil",
  },
  {
    level: "Platinum",
    minPoints: 3000,
    minTickets: 0,
    reward: "Insignă Platinum pe profil",
  },
];

export function levelFor(points: number, tickets: number): Level {
  let current: Level = "Bronze";
  for (const l of LEVELS) {
    if (points >= l.minPoints && tickets >= l.minTickets) current = l.level;
    else break;
  }
  return current;
}

export function nextLevel(points: number, tickets: number) {
  const current = levelFor(points, tickets);
  const idx = LEVELS.findIndex((l) => l.level === current);
  const next = LEVELS[idx + 1];
  if (!next) return null;
  return {
    ...next,
    pointsLeft: Math.max(0, next.minPoints - points),
    ticketsLeft: Math.max(0, next.minTickets - tickets),
    progress: Math.min(1, points / next.minPoints),
  };
}
