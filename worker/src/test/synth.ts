/**
 * Synthetic "concert" for tests: a song with a known tempo and no repeated
 * bars, plus fan recordings of it degraded the way a phone in a crowd does it.
 */
import { writeFile } from "node:fs/promises";
import { ffmpeg } from "../ff.js";

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export const SONG_RATE = 22050;

export function synthSong(seconds: number, bpm: number, seed = 7): Float32Array {
  const rand = rng(seed);
  const n = Math.round(seconds * SONG_RATE);
  const out = new Float32Array(n);
  const beat = 60 / bpm;
  const scale = [0, 2, 3, 5, 7, 8, 10, 12, 14, 15];
  const hz = (semi: number) => 110 * Math.pow(2, semi / 12);
  const beats = Math.ceil(seconds / beat);

  let chord = [0, 3, 7];
  for (let b = 0; b < beats; b++) {
    const t0 = Math.round(b * beat * SONG_RATE);
    if (b % 4 === 0) {
      const root = scale[Math.floor(rand() * 6)];
      chord = [root, root + (rand() < 0.5 ? 3 : 4), root + 7];
    }
    const melody = hz(12 + scale[Math.floor(rand() * scale.length)]);
    const melody2 = hz(12 + scale[Math.floor(rand() * scale.length)]);
    const len = Math.round(beat * SONG_RATE);
    for (let i = 0; i < len && t0 + i < n; i++) {
      const t = i / SONG_RATE;
      let v = 0;
      // kick on every beat
      v += 0.9 * Math.sin(2 * Math.PI * (50 + 80 * Math.exp(-t * 30)) * t) * Math.exp(-t * 12);
      // snare on 2 and 4
      if (b % 2 === 1) v += 0.35 * (rand() * 2 - 1) * Math.exp(-t * 18);
      // hats on 8ths
      const th = t % (beat / 2);
      v += 0.12 * (rand() * 2 - 1) * Math.exp(-th * 60);
      // pad
      for (const c of chord) v += 0.09 * Math.sin(2 * Math.PI * hz(c + 12) * t);
      // melody: two notes per beat
      const f = t < beat / 2 ? melody : melody2;
      const tm = t % (beat / 2);
      v += 0.22 * Math.sin(2 * Math.PI * f * tm) * Math.exp(-tm * 6);
      out[t0 + i] += v;
    }
  }
  let peak = 0;
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(out[i]));
  for (let i = 0; i < n; i++) out[i] = (out[i] / peak) * 0.8;
  return out;
}

export async function writeWav(path: string, samples: Float32Array, rate = SONG_RATE) {
  const buf = Buffer.alloc(44 + samples.length * 2);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + samples.length * 2, 4);
  buf.write("WAVEfmt ", 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(rate, 24);
  buf.writeUInt32LE(rate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(samples.length * 2, 40);
  for (let i = 0; i < samples.length; i++) {
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), 44 + i * 2);
  }
  await writeFile(path, buf);
}

/** A clean "official" camera: landscape, the song as its audio. */
export async function makeOfficialVideo(songWav: string, out: string, seconds: number) {
  await ffmpeg([
    "-y",
    "-f", "lavfi", "-i", `testsrc2=size=640x360:rate=30:duration=${seconds}`,
    "-i", songWav,
    "-vf", "drawtext=text='OFICIAL %{pts\\:hms}':fontsize=28:fontcolor=white:box=1:boxcolor=black@0.6:x=20:y=20",
    "-t", String(seconds),
    "-c:v", "libx264", "-preset", "ultrafast", "-crf", "30", "-pix_fmt", "yuv420p",
    "-c:a", "aac", "-b:a", "128k", "-shortest", out,
  ]);
}

/**
 * A fan's phone recording: starts `offset` seconds into the show, portrait,
 * with crowd noise, a muffled and clipped mic, echo and a low bitrate.
 */
export async function makeFanVideo(opts: {
  songWav: string;
  out: string;
  offset: number;
  seconds: number;
  label: string;
  color: string;
  /** Crowd noise level relative to the music, 0..1. */
  noise: number;
  portrait?: boolean;
}) {
  const size = opts.portrait === false ? "640x360" : "360x640";
  await ffmpeg([
    "-y",
    "-f", "lavfi", "-i", `color=c=${opts.color}:size=${size}:rate=30:duration=${opts.seconds}`,
    "-ss", opts.offset.toFixed(3), "-t", String(opts.seconds), "-i", opts.songWav,
    "-f", "lavfi", "-i", `anoisesrc=color=pink:amplitude=${opts.noise}:duration=${opts.seconds}`,
    "-filter_complex",
    [
      `[0:v]drawtext=text='${opts.label} %{pts\\:hms}':fontsize=26:fontcolor=white:box=1:boxcolor=black@0.6:x=16:y=h/2[v]`,
      // phone mic: band-limited, pushed into clipping, room echo, crowd on top
      `[1:a]highpass=f=180,lowpass=f=3200,volume=6,asoftclip=type=hard,aecho=0.8:0.7:35:0.35[m]`,
      `[m][2:a]amix=inputs=2:normalize=0,volume=0.7[a]`,
    ].join(";"),
    "-map", "[v]", "-map", "[a]",
    "-t", String(opts.seconds),
    "-c:v", "libx264", "-preset", "ultrafast", "-crf", "32", "-pix_fmt", "yuv420p",
    "-c:a", "aac", "-b:a", "48k", "-ac", "1", opts.out,
  ]);
}
