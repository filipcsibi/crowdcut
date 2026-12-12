import { createHash } from "node:crypto";

export const HOOK_ANGLES = ["fomo", "insider", "provocare", "pov", "hype", "nostalgie"] as const;
export const CAPTION_STYLES = ["intrebare", "declaratie", "provocare", "minimal"] as const;

export type Variation = {
  seed: string;
  hookAngle: (typeof HOOK_ANGLES)[number];
  captionStyle: (typeof CAPTION_STYLES)[number];
  /** Pixel shift of the 720x1280 crop inside the slightly zoomed frame. */
  cropDx: number;
  cropDy: number;
  /** Index used to pick from the fallback hook library. */
  pick: number;
};

/**
 * seed = hash(creator, campaign, n). The part of the show, the cut pattern, the
 * camera order (see plan.ts), the hook angle, the caption style and the crop
 * shift all derive from it: same inputs, same aftermovie; two fans, two edits.
 */
export function variation(creatorId: string, campaignId: string, n: number): Variation {
  const seed = createHash("sha256").update(`${creatorId}:${campaignId}:${n}`).digest();
  const u32 = (i: number) => seed.readUInt32BE((i * 4) % 28);
  return {
    seed: seed.toString("hex").slice(0, 16),
    hookAngle: HOOK_ANGLES[u32(2) % HOOK_ANGLES.length],
    captionStyle: CAPTION_STYLES[u32(3) % CAPTION_STYLES.length],
    cropDx: (u32(4) % 25) - 12,
    cropDy: (u32(5) % 41) - 20,
    pick: u32(6),
  };
}
