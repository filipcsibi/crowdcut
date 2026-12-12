import type { ClipStatus, TemplateId } from "./types";

/**
 * Static-data mode (no Supabase keys yet): a fake aftermovie whose progress is
 * derived from the timestamp inside its id, so the whole flow can be walked on
 * a phone. Nothing is uploaded in this mode.
 */
export function makeDemoId(template: TemplateId, code: string, files: number) {
  return `demo-${Date.now()}-${template}-${code}-${files}`;
}

export function parseDemoId(id: string) {
  const m =
    /^demo-(\d+)-(drop|karaoke|reaction|pov)-([A-Z0-9]+)(?:-(\d))?$/.exec(id);
  if (!m) return null;
  return {
    startedAt: Number(m[1]),
    template: m[2] as TemplateId,
    code: m[3],
    files: Number(m[4] ?? 1),
  };
}

export function demoStatus(startedAt: number): ClipStatus {
  const t = Date.now() - startedAt;
  if (t < 2200) return "syncing";
  if (t < 3800) return "picking";
  if (t < 5400) return "writing";
  if (t < 7500) return "rendering";
  return "ready";
}

export const DEMO_TEXT: Record<TemplateId, { hook: string; caption: string }> =
  {
    drop: {
      hook: "Stai până la drop",
      caption: "Zi-mi că nu vrei să fii acolo la anul.",
    },
    karaoke: {
      hook: "Știi versurile? Dovedește",
      caption: "Le știu pe toate. Ne vedem în primul rând.",
    },
    reaction: {
      hook: "Reacția mea sinceră",
      caption: "Am văzut asta și mi-am luat bilet. Atât.",
    },
    pov: {
      hook: "POV: ești în primul rând",
      caption: "POV: vara ta arată așa. Link în bio.",
    },
  };
