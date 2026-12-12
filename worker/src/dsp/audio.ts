import { spawn } from "node:child_process";
import { FFMPEG } from "../env.js";

export const SYNC_RATE = 8000;

/** Decode any media file's audio to mono float PCM via ffmpeg. */
export function decodePcm(
  path: string,
  opts: { sampleRate?: number; start?: number; duration?: number } = {},
): Promise<Float32Array> {
  const rate = opts.sampleRate ?? SYNC_RATE;
  const args = ["-hide_banner", "-nostdin", "-loglevel", "error"];
  if (opts.start) args.push("-ss", opts.start.toFixed(3));
  if (opts.duration) args.push("-t", opts.duration.toFixed(3));
  args.push("-i", path, "-vn", "-ac", "1", "-ar", String(rate), "-f", "f32le", "pipe:1");

  return new Promise((resolve, reject) => {
    const child = spawn(FFMPEG, args);
    const chunks: Buffer[] = [];
    let stderr = "";
    child.stdout.on("data", (c: Buffer) => chunks.push(c));
    child.stderr.on("data", (d) => (stderr += d));
    child.on("error", reject);
    child.on("close", (code) => {
      if (code !== 0) return reject(new Error(`audio decode failed: ${stderr.slice(-400)}`));
      const buf = Buffer.concat(chunks);
      // Copy into an aligned buffer: Buffer.concat may return an unaligned slice.
      const out = new Float32Array(Math.floor(buf.length / 4));
      Buffer.from(out.buffer).set(buf.subarray(0, out.length * 4));
      resolve(out);
    });
  });
}
