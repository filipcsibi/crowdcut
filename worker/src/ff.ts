import { spawn } from "node:child_process";
import { FFMPEG } from "./env.js";

export function ffmpeg(args: string[], cwd?: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(FFMPEG, ["-hide_banner", "-nostdin", ...args], { cwd });
    let stderr = "";
    child.stderr.on("data", (d) => {
      stderr += d;
      if (stderr.length > 200_000) stderr = stderr.slice(-100_000);
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve(stderr);
      else reject(new Error(`ffmpeg exited ${code}: ${stderr.slice(-1500)}`));
    });
  });
}

/** Duration in seconds, read from ffmpeg's own banner (ffmpeg-static ships no ffprobe). */
export async function probeDuration(path: string): Promise<number> {
  const out = await new Promise<string>((resolve, reject) => {
    const child = spawn(FFMPEG, ["-hide_banner", "-i", path]);
    let stderr = "";
    child.stderr.on("data", (d) => (stderr += d));
    child.on("error", reject);
    child.on("close", () => resolve(stderr)); // exits 1 with no output file: expected
  });
  const m = /Duration: (\d+):(\d+):(\d+(?:\.\d+)?)/.exec(out);
  if (!m) throw new Error(`Could not read duration of ${path}`);
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
}

/**
 * Pre-render a 1080x1920 base clip with blur-fill: the blurred source fills the
 * frame, the original sits centred on top. No reframing, no cropped faces.
 * Audio is re-encoded at its original speed and pitch.
 */
export async function blurFill(src: string, start: number, duration: number, out: string, opts: { crf?: number } = {}) {
  const filter = [
    "[0:v]fps=30,split[a][b]",
    // Blur at quarter resolution: same look, a fraction of the cost.
    "[a]scale=270:480:force_original_aspect_ratio=increase,crop=270:480,boxblur=9:2,scale=1080:1920,eq=brightness=-0.12[bg]",
    "[b]scale=1080:1920:force_original_aspect_ratio=decrease:force_divisible_by=2[fg]",
    "[bg][fg]overlay=(W-w)/2:(H-h)/2,format=yuv420p[v]",
  ].join(";");
  await ffmpeg([
    "-y",
    "-ss", start.toFixed(3),
    "-t", duration.toFixed(3),
    "-i", src,
    "-filter_complex", filter,
    "-map", "[v]",
    "-map", "0:a?",
    "-c:v", "libx264", "-preset", "veryfast", "-crf", String(opts.crf ?? 20),
    // Keyframe every 0.5s so the per-user start offset can seek cleanly.
    "-g", "15",
    "-c:a", "aac", "-b:a", "160k", "-ar", "44100",
    "-movflags", "+faststart",
    out,
  ]);
}

/** One JPEG frame, used as a thumbnail in the library and for the AI shot review. */
export async function grabFrame(src: string, at: number, out: string, width = 360) {
  await ffmpeg(["-y", "-ss", at.toFixed(2), "-i", src, "-frames:v", "1", "-vf", `scale=${width}:-2`, "-q:v", "4", out]);
}

/** creation_time from the container, if the phone wrote one. Rough capture time. */
export async function probeCreationTime(path: string): Promise<Date | null> {
  const out = await new Promise<string>((resolve, reject) => {
    const child = spawn(FFMPEG, ["-hide_banner", "-i", path]);
    let stderr = "";
    child.stderr.on("data", (d) => (stderr += d));
    child.on("error", reject);
    child.on("close", () => resolve(stderr));
  });
  const m = /creation_time\s*:\s*(\S+)/.exec(out);
  if (!m) return null;
  const d = new Date(m[1]);
  return Number.isNaN(d.getTime()) ? null : d;
}

export async function hasVideoStream(path: string): Promise<boolean> {
  const out = await new Promise<string>((resolve, reject) => {
    const child = spawn(FFMPEG, ["-hide_banner", "-i", path]);
    let stderr = "";
    child.stderr.on("data", (d) => (stderr += d));
    child.on("error", reject);
    child.on("close", () => resolve(stderr));
  });
  // Cover art in an audio file shows up as an "attached pic" video stream: not real video.
  return out.split("\n").some((l) => /Stream #.*Video:/.test(l) && !/attached pic/.test(l));
}

/**
 * Brightness of a clip over time: one value (0-255) every 1/rate seconds.
 * Used to start a shot in the dark and let it end bright.
 */
export async function lumaCurve(path: string, rate = 4): Promise<number[]> {
  const out = await new Promise<string>((resolve, reject) => {
    const child = spawn(FFMPEG, [
      "-hide_banner", "-nostdin", "-loglevel", "error", "-i", path,
      "-vf", `fps=${rate},scale=48:-2,signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-`,
      "-an", "-f", "null", "-",
    ]);
    let stdout = "";
    child.stdout.on("data", (d) => (stdout += d));
    child.on("error", reject);
    child.on("close", () => resolve(stdout));
  });
  return [...out.matchAll(/YAVG=([0-9.]+)/g)].map((m) => Number(m[1]));
}
