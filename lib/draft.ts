/**
 * What the fan has chosen so far for one campaign, kept while they hop between
 * the upload page, the gallery and the template page. Files cannot be stored,
 * so they live in memory (they survive in-app navigation, not a reload).
 */
import type { LookId } from "./looks";

export type SourceMode = "own" | "mix" | "gallery";
export type Draft = {
  look: LookId;
  mode: SourceMode;
  picks: string[];
  /** Artist or title per file, keyed by name + size. */
  titles: Record<string, string>;
};

const DEFAULT: Draft = {
  look: "cinematic",
  mode: "mix",
  picks: [],
  titles: {},
};
const files = new Map<string, File[]>();
export const MAX_PICKS = 8;

export function draftFiles(campaignId: string): File[] {
  return files.get(campaignId) ?? [];
}
export function setDraftFiles(campaignId: string, next: File[]) {
  files.set(campaignId, next);
}

export function readDraft(campaignId: string): Draft {
  if (typeof window === "undefined") return DEFAULT;
  try {
    const raw = window.sessionStorage.getItem(`cc_draft_${campaignId}`);
    return raw
      ? { ...DEFAULT, ...(JSON.parse(raw) as Partial<Draft>) }
      : DEFAULT;
  } catch {
    return DEFAULT;
  }
}

export function writeDraft(campaignId: string, patch: Partial<Draft>): Draft {
  const next = { ...readDraft(campaignId), ...patch };
  try {
    window.sessionStorage.setItem(
      `cc_draft_${campaignId}`,
      JSON.stringify(next),
    );
  } catch {
    // private mode: the choice still holds for this page
  }
  return next;
}
