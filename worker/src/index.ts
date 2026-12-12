/**
 * CrowdCut worker. Polls the `jobs` table, claims jobs atomically
 * (claim_job()), and runs up to WORKER_CONCURRENCY of them at once.
 */
import { CONCURRENCY, FFMPEG } from "./env.js";
import { ingestJob, renderJob } from "./jobs.js";
import type { Store } from "./store.js";
import { SupabaseStore } from "./store-supabase.js";
import type { JobRow } from "./types.js";

export async function runJob(store: Store, job: JobRow, log: (m: string) => void = console.log) {
  try {
    if (job.kind === "ingest") {
      await ingestJob(store, job.footage_id!);
      const f = await store.getFootage(job.footage_id!);
      log(`[ingest] ${f.id} ${f.status}${f.t_start !== null ? ` at ${f.t_start}s` : ""} confidence=${f.confidence ?? 0}${f.error ? ` (${f.error})` : ""}`);
    } else {
      const r = await renderJob(store, job.clip_id!);
      log(`[render] ${r.clipId} angles=${r.angles} shots=${r.shots}${r.solo ? " solo" : ""} text=${r.text} total=${r.seconds.toFixed(1)}s`);
    }
    await store.finishJob(job.id);
  } catch (e) {
    const message = (e as Error).message.slice(0, 500);
    log(`[fail] ${job.kind} ${job.clip_id ?? job.footage_id}: ${message}`);
    await store.finishJob(job.id, message);
    if (job.kind === "render" && job.clip_id) {
      await store.updateClip(job.clip_id, { status: "failed", error: message });
    }
  }
}

async function main() {
  const store = new SupabaseStore();
  console.log(
    `CrowdCut worker up. concurrency=${CONCURRENCY} ffmpeg=${FFMPEG} ` +
      `claude=${Boolean(process.env.ANTHROPIC_API_KEY)} scribe=${Boolean(process.env.ELEVENLABS_API_KEY)}`,
  );

  let active = 0;
  let stopping = false;
  const stop = () => {
    stopping = true;
    console.log("Stopping after in-flight jobs...");
  };
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);

  while (!stopping || active > 0) {
    while (!stopping && active < CONCURRENCY) {
      let job: JobRow | null = null;
      try {
        job = await store.claimJob();
      } catch (e) {
        console.error((e as Error).message);
      }
      if (!job) break;
      active++;
      void runJob(store, job).finally(() => active--);
    }
    await new Promise((r) => setTimeout(r, active > 0 ? 250 : 800));
  }
}

// Only start polling when run directly (tests import runJob).
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split("/").pop()!)) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
