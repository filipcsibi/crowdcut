/** AI analysis of the organiser's master recording: transcript and highlights. */
import { readFile } from "node:fs/promises";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import type { Moment, Word } from "./types.js";

const MODEL = "claude-sonnet-5-5";

/** ElevenLabs Scribe with word timestamps. Returns [] when there is no key. */
export async function transcribe(audioPath: string, log: (m: string) => void): Promise<Word[]> {
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) {
    log("No ELEVENLABS_API_KEY: skipping transcription, aftermovies will have no word-by-word captions.");
    return [];
  }
  const form = new FormData();
  form.append("model_id", process.env.ELEVENLABS_STT_MODEL ?? "scribe_v2");
  form.append("timestamps_granularity", "word");
  form.append("tag_audio_events", "false");
  form.append("file", new Blob([await readFile(audioPath)], { type: "audio/mp4" }), "audio.m4a");
  const res = await fetch("https://api.elevenlabs.io/v1/speech-to-text", {
    method: "POST",
    headers: { "xi-api-key": key },
    body: form,
  });
  if (!res.ok) throw new Error(`Scribe failed: ${res.status} ${(await res.text()).slice(0, 300)}`);
  const json = (await res.json()) as { words?: { text: string; start: number; end: number; type: string }[] };
  return (json.words ?? [])
    .filter((w) => w.type === "word" && w.text.trim())
    .map((w) => ({ w: w.text.trim(), s: +w.start.toFixed(3), e: +w.end.toFixed(3) }));
}

/** Keep Scribe's timings, swap in the corrected words (spread proportionally if counts differ). */
export function applyCorrectedLyrics(words: Word[], corrected: string, log: (m: string) => void): Word[] {
  const fixed = corrected.split(/\s+/).filter(Boolean);
  if (words.length === 0 || fixed.length === 0) return words;
  if (fixed.length === words.length) return words.map((w, i) => ({ ...w, w: fixed[i] }));
  log(`Corrected lyrics have ${fixed.length} words, transcript has ${words.length}: timings are approximated.`);
  return fixed.map((w, i) => {
    const pos = (i / fixed.length) * words.length;
    const a = words[Math.min(words.length - 1, Math.floor(pos))];
    const b = words[Math.min(words.length - 1, Math.floor(pos + words.length / fixed.length))];
    const s = a.s + (pos % 1) * (a.e - a.s);
    return { w, s: +s.toFixed(3), e: +Math.max(s + 0.12, Math.min(b.e, s + 0.6)).toFixed(3) };
  });
}

const MomentsOutput = z.object({
  moments: z.array(
    z.object({
      id: z.string().describe("m1, m2, ..."),
      start: z.number().describe("Start in seconds"),
      end: z.number().describe("End in seconds"),
      type: z.enum(["drop", "hook", "quote", "visual"]),
      why: z.string().describe("One short Romanian sentence: what happens and why it stops the scroll"),
      hook_potential: z.number().describe("0-100"),
    }),
  ),
});

const SYSTEM = `You are a short-form video editor reviewing the official recording of a live show (concert, festival set, club night) to mark its highlights. Fans' phone footage of the same show will be cut into vertical aftermovies around the moments you pick.

You receive about 20 still frames with their timestamps and, when available, a transcript with word-level timestamps.

Return 5 to 8 non-overlapping highlights (fewer if the recording is too short to hold them). Each one:
- lasts between 10 and 20 seconds and lies fully inside the recording;
- starts on a clean entry point: the start of a sung line, a beat before a drop, or a cut. Never start or end in the middle of a word (use the word timestamps);
- has a type: "drop" (energy peak, beat drop, crowd eruption), "hook" (chorus or the line everyone sings), "quote" (a lyric or something said on stage that stands on its own), "visual" (pyro, lights, confetti, a striking wide shot);
- has "why": one short sentence in Romanian saying what happens and why it stops the scroll;
- has "hook_potential" from 0 to 100, judged strictly: reserve 90+ for one or two moments.

Cover different parts of the show and include at least two different types when the material allows. Base everything only on what is in the frames and transcript: do not name people or invent details you cannot see or read.`;

export async function pickMoments(frames: { t: number; path: string }[], words: Word[], duration: number): Promise<Moment[]> {
  const client = new Anthropic();
  const transcript = words.length
    ? words.map((w) => `[${w.s.toFixed(2)}] ${w.w}`).join(" ")
    : "(no transcript: instrumental or not transcribed)";

  const content: Anthropic.ContentBlockParam[] = [
    {
      type: "text",
      text: `Recording duration: ${duration.toFixed(1)}s.\n\nTranscript with word start times in seconds:\n${transcript}\n\nFrames:`,
    },
  ];
  for (const frame of frames) {
    content.push({ type: "text", text: `t=${frame.t}s` });
    content.push({
      type: "image",
      source: { type: "base64", media_type: "image/jpeg", data: (await readFile(frame.path)).toString("base64") },
    });
  }

  const message = await client.messages.parse({
    model: MODEL,
    // Room for the model to think about the whole recording before it answers.
    max_tokens: 8000,
    system: [{ type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } }],
    messages: [{ role: "user", content }],
    output_config: { format: zodOutputFormat(MomentsOutput) },
  });
  if (!message.parsed_output) throw new Error("Sonnet returned no parseable moments");

  // Clamp to the recording, drop overlaps.
  const out: Moment[] = [];
  for (const m of [...message.parsed_output.moments].sort((a, b) => a.start - b.start)) {
    const start = Math.max(0, Math.min(m.start, duration));
    const end = Math.min(duration, Math.max(start, m.end));
    const prev = out[out.length - 1];
    if (end - start < 4 || (prev && start < prev.end)) continue;
    out.push({ ...m, id: `m${out.length + 1}`, start, end, hook_potential: Math.round(Math.max(0, Math.min(100, m.hook_potential))) });
  }
  return out;
}
