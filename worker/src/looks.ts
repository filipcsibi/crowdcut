/**
 * Colour looks: one ffmpeg filter chain each, applied to the finished picture
 * before any text is drawn on it, so subtitles and the end card stay clean.
 * The frame at that point is always 1080x1920.
 */
export type LookId = "mono" | "cinematic" | "retro" | "vibrant";

export const LOOKS: Record<LookId, { label: string; filter: string }> = {
  // Black and white with a little more bite and a fine film grain.
  mono: {
    label: "Alb-negru",
    filter: "hue=s=0,eq=contrast=1.2:brightness=-0.02:gamma=0.96,noise=alls=8:allf=t",
  },
  // Teal shadows, warm highlights, soft vignette, and letterbox bars.
  cinematic: {
    label: "Cinematic",
    filter: [
      "eq=contrast=1.12:saturation=1.1:gamma=0.97",
      "colorbalance=rs=-0.07:bs=0.09:rm=0.02:bm=-0.02:rh=0.09:bh=-0.08",
      "vignette=angle=PI/5",
      "drawbox=x=0:y=0:w=iw:h=156:color=black:t=fill",
      "drawbox=x=0:y=ih-156:w=iw:h=156:color=black:t=fill",
    ].join(","),
  },
  // Faded and warm, like a camcorder tape: lifted blacks, grain, heavy vignette.
  retro: {
    label: "Retro",
    filter: "curves=preset=vintage,eq=saturation=0.85:contrast=1.04:brightness=0.05:gamma=1.08,noise=alls=13:allf=t+u,vignette=angle=PI/5",
  },
  // Loud colours and crisp edges: stage lights that pop.
  vibrant: {
    label: "Vibrant",
    filter: "eq=saturation=1.5:contrast=1.1:gamma=1.02,unsharp=7:7:0.7:7:7:0.0",
  },
};

export const DEFAULT_LOOK: LookId = "cinematic";

export function lookFilter(look: string | null | undefined): string {
  return LOOKS[(look as LookId) ?? DEFAULT_LOOK]?.filter ?? LOOKS[DEFAULT_LOOK].filter;
}
