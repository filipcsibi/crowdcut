/**
 * AI shot review. Looks at three frames of a fan's clip and says how usable it
 * is in a multicam edit, so the planner can favour steady shots of the stage
 * over thumbs, floors and pitch-black frames. Optional: without an API key
 * every clip gets a neutral 0.5.
 */
import { readFile } from "node:fs/promises";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";

const MODEL = "claude-haiku-5-5";

const Output = z.object({
  quality: z.number().describe("0-100: how usable this clip is as a camera angle in a concert aftermovie"),
  tags: z.array(z.enum(["stage", "crowd", "selfie", "screen", "lights", "dark", "blurry", "obstructed", "other"])),
  reason: z.string().describe("One short English sentence"),
});

const SYSTEM = `You review phone footage filmed by fans at concerts and festivals, to decide how usable each clip is as one camera angle in a multicam aftermovie.

You get three frames from one clip (start, middle, end). Judge only what is visible.

quality, 0 to 100:
- 80-100: the stage, the artist or the light show is clearly visible, reasonably framed and exposed, steady across the three frames.
- 50-79: usable: crowd shots with atmosphere, hands in the air, distant stage, some blur or blown-out lights.
- 20-49: weak: mostly dark, heavily blurred, a head or a phone blocking most of the frame.
- 0-19: unusable: black frames, the floor, a pocket, a finger over the lens, a screen recording.

tags: every tag that applies. "screen" means the clip films a video wall or another screen rather than the scene itself.

Do not identify or describe any person. Do not comment on anyone's appearance. Return only the JSON object.`;

let client: Anthropic | null = null;

export type ShotReview = { quality: number; tags: string[] };

export async function reviewShot(framePaths: string[]): Promise<ShotReview | null> {
  if (!process.env.ANTHROPIC_API_KEY || framePaths.length === 0) return null;
  client ??= new Anthropic({ maxRetries: 0 });
  try {
    const content: Anthropic.ContentBlockParam[] = [];
    for (const path of framePaths) {
      content.push({
        type: "image",
        source: { type: "base64", media_type: "image/jpeg", data: (await readFile(path)).toString("base64") },
      });
    }
    content.push({ type: "text", text: "Review this clip." });
    const message = await client.messages.parse(
      {
        model: MODEL,
        max_tokens: 500,
        thinking: { type: "disabled" },
        system: [{ type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } }],
        messages: [{ role: "user", content }],
        output_config: { format: zodOutputFormat(Output) },
      },
      { timeout: 10000, signal: AbortSignal.timeout(10000) },
    );
    const out = message.parsed_output;
    if (!out) return null;
    return { quality: Math.max(0, Math.min(1, out.quality / 100)), tags: out.tags };
  } catch {
    return null; // the review is a nice-to-have: never fail an upload over it
  }
}
