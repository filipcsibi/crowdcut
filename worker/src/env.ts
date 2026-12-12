import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

// Local dev: share the Next app's .env.local. In Docker the env comes from the platform.
// Tests set CROWDCUT_TEST=1: they must not pick up real keys and call paid APIs.
if (!process.env.CROWDCUT_TEST) {
  for (const file of [resolve(ROOT, ".env"), resolve(ROOT, "../.env.local")]) {
    if (existsSync(file)) dotenv.config({ path: file, quiet: true });
  }
}

/**
 * ffmpeg must be built with libass (the `subtitles` filter). The Docker image's
 * ffmpeg has it. Homebrew's often does not, so local dev uses ffmpeg-static.
 */
function resolveFfmpeg(): string {
  if (process.env.FFMPEG_PATH) return process.env.FFMPEG_PATH;
  try {
    const path = createRequire(import.meta.url)("ffmpeg-static") as string | null;
    if (path && existsSync(path)) return path;
  } catch {
    // not installed in production
  }
  return "ffmpeg";
}

export const FFMPEG = resolveFfmpeg();
export const FONTS_DIR = resolve(ROOT, "fonts");
/** Personal ticket links are off for now: fans earn coins instead. Mirrors lib/features.ts in the app. */
export const TICKET_LINKS = process.env.TICKET_LINKS === "1";
/** Placing fan clips on the show timeline by sound. Off for now: set SOUND_SYNC=1 to turn it back on. */
export const SOUND_SYNC = process.env.SOUND_SYNC === "1" || process.env.CROWDCUT_TEST === "1";
export const CONCURRENCY = Math.max(1, Number(process.env.WORKER_CONCURRENCY) || 4);

export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing env var ${name}. See .env.example.`);
  return value;
}
