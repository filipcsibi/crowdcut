/**
 * Multicam compose: N trimmed shots from 720x1280 proxies, concatenated on a
 * frame grid, under one continuous audio track, with the ASS overlay on top.
 * The audio is only trimmed and faded at the edges: never sped up or pitched.
 */
import { mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { FONTS_DIR } from "./env.js";
import { ffmpeg } from "./ff.js";

const FPS = 30;
/** Output frame. Text is laid out on a 720x1280 canvas and scaled up by libass. */
export const OUT_W = 1080;
export const OUT_H = 1920;
const ZOOM_W = 1126;
const ZOOM_H = 2002;
/** Crop offsets arrive in 720p pixels. */
const PX = OUT_W / 720;

export type ComposeShot = {
  /** Local path of a 720x1280 30fps proxy */
  path: string;
  /** Seconds into that file where the shot starts */
  seek: number;
  /** Shot length in seconds, on screen */
  duration: number;
  /** Picture speed: 0.5 = half-speed slow motion. Only the picture: the soundtrack is never touched. */
  speed?: number;
  /** Slow push-in over the shot: 1.08 = ends 8% closer than it starts. */
  pushIn?: number;
};

export async function composeMulticam(input: {
  shots: ComposeShot[];
  /** Continuous soundtrack: the master recording, or the fan's own clip */
  audio: { path: string; seek: number };
  ass: string;
  outPath: string;
  cropDx?: number;
  cropDy?: number;
  /** ffmpeg filter chain for the colour look, applied before the text overlay. */
  look?: string;
  /** Fade the picture to black (the text drawn afterwards stays visible on it). */
  fadeOut?: { start: number; duration: number };
  /** Filter chain applied last, over picture AND text (a strobe, for instance). */
  after?: string;
  /** Hold the last frame so the clip lasts this long (used with fadeOut: text on black). */
  padTo?: number;
}): Promise<{ duration: number }> {
  if (input.shots.length === 0) throw new Error("Nothing to compose");

  // Snap every cut to the frame grid so picture and sound cannot drift apart.
  let t = 0;
  const frames: number[] = [];
  let done = 0;
  for (const s of input.shots) {
    t += s.duration;
    const upTo = Math.round(t * FPS);
    frames.push(Math.max(1, upTo - done));
    done = upTo;
  }
  const shotsDuration = done / FPS;
  const duration = input.padTo && input.padTo > shotsDuration ? Math.round(input.padTo * FPS) / FPS : shotsDuration;

  const args: string[] = ["-y"];
  const filters: string[] = [];
  input.shots.forEach((s, i) => {
    const speed = s.speed && s.speed > 0 ? s.speed : 1;
    // Slow motion needs less source for the same time on screen.
    args.push("-ss", Math.max(0, s.seek).toFixed(3), "-t", ((frames[i] / FPS) * speed + 0.5).toFixed(3), "-i", s.path);
    const push =
      s.pushIn && s.pushIn > 1
        ? `zoompan=z='1+${(s.pushIn - 1).toFixed(4)}*on/${frames[i]}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=${OUT_W}x${OUT_H}:fps=${FPS},`
        : "";
    filters.push(
      `[${i}:v]setpts=(PTS-STARTPTS)/${speed},fps=${FPS},scale=${OUT_W}:${OUT_H},${push}trim=end_frame=${frames[i]},setpts=PTS-STARTPTS,setsar=1[v${i}]`,
    );
  });
  const a = input.shots.length;
  args.push("-ss", Math.max(0, input.audio.seek).toFixed(3), "-t", (duration + 0.5).toFixed(3), "-i", input.audio.path);

  const x = Math.round((ZOOM_W - OUT_W) / 2 + (input.cropDx ?? 0) * PX);
  const y = Math.round((ZOOM_H - OUT_H) / 2 + (input.cropDy ?? 0) * PX);
  filters.push(
    `${input.shots.map((_, i) => `[v${i}]`).join("")}concat=n=${a}:v=1:a=0,` +
      (duration > shotsDuration ? `tpad=stop_mode=clone:stop_duration=${(duration - shotsDuration + 0.2).toFixed(3)},` : "") +
      `scale=${ZOOM_W}:${ZOOM_H},crop=${OUT_W}:${OUT_H}:${x}:${y},${input.look ? `${input.look},` : ""}` +
      (input.fadeOut ? `fade=t=out:st=${input.fadeOut.start.toFixed(3)}:d=${input.fadeOut.duration.toFixed(3)},` : "") +
      `subtitles=sub.ass:fontsdir=fonts,${input.after ? `${input.after},` : ""}format=yuv420p[v]`,
    `[${a}:a]atrim=0:${duration.toFixed(3)},asetpts=PTS-STARTPTS,` +
      `afade=t=in:d=0.04,afade=t=out:st=${Math.max(0, duration - 0.25).toFixed(3)}:d=0.25[a]`,
  );

  const dir = await mkdtemp(join(tmpdir(), "crowdcut-"));
  try {
    await writeFile(join(dir, "sub.ass"), input.ass);
    await symlink(FONTS_DIR, join(dir, "fonts"));
    await ffmpeg(
      [
        ...args,
        "-filter_complex", filters.join(";"),
        "-map", "[v]", "-map", "[a]",
        "-t", duration.toFixed(3),
        // Capped bitrate: a 15s clip stays around 2-3 MB, so it plays and shares over 4G.
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-maxrate", "4500k", "-bufsize", "9000k",
        "-c:a", "aac", "-b:a", "128k", "-ar", "44100",
        "-movflags", "+faststart",
        input.outPath,
      ],
      dir,
    );
    return { duration };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
