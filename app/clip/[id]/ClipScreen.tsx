"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { TICKET_LINKS } from "@/lib/features";
import type { ClipStatus, FootageStatus } from "@/lib/types";

type ClipState = {
  id: string;
  demo: boolean;
  status: ClipStatus;
  code?: string;
  campaign_title?: string | null;
  /** false while the event has no official recording: nothing can be synced to it yet */
  event_ready?: boolean;
  /** Sync result of each file the fan uploaded for this aftermovie */
  footage?: { status: FootageStatus }[];
  video_url?: string | null;
  hook_text?: string | null;
  caption?: string | null;
  hashtags?: string[] | null;
  hook_score?: number | null;
  score_reasons?: string[] | null;
  angle_count?: number | null;
  /** Other fans who filmed the same seconds of the show */
  crowd_count?: number | null;
  /** None of the uploads could be placed in the show: made from the fan's clip alone */
  solo?: boolean;
  segment_label?: string | null;
  /** Other fans whose footage is in the edit */
  credits?: string[];
  error?: string | null;
};

const STEPS: { key: ClipStatus[]; label: string }[] = [
  { key: ["uploading", "syncing"], label: "Pregătesc filmările" },
  { key: ["queued", "picking"], label: "Aleg momentul" },
  { key: ["writing"], label: "Scriu hook-ul" },
  { key: ["rendering"], label: "Montez clipul" },
];

const CHECKLIST = TICKET_LINKS
  ? ["Activez Disclose commercial content", "Pun linkul în bio"]
  : ["Activez Disclose commercial content"];

export function ClipScreen({ id }: { id: string }) {
  const [clip, setClip] = useState<ClipState | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const res = await fetch(`/api/clips/${id}`, { cache: "no-store" });
        if (res.status === 404) return setMissing(true);
        if (res.ok) {
          const json = (await res.json()) as ClipState;
          if (stop) return;
          setClip(json);
          if (json.status === "ready" || json.status === "failed") return;
        }
      } catch {
        // flaky 4G: keep polling
      }
      if (!stop) timer = setTimeout(poll, 1200);
    }
    poll();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [id]);

  if (missing) {
    return (
      <Shell>
        <h1 className="h-display mt-16">Clipul ăsta nu există.</h1>
        <Link href="/" className="btn-ghost mt-8 self-start">
          Înapoi la campanii
        </Link>
      </Shell>
    );
  }

  if (clip?.status === "failed") {
    return (
      <Shell>
        <h1 className="h-display mt-16">Ceva s-a blocat la montaj.</h1>
        <p className="mt-4 text-muted">Nu e de la tine. Mai dă-i o dată.</p>
        <Link href="/" className="btn-ghost mt-8 self-start">
          Încearcă din nou
        </Link>
      </Shell>
    );
  }

  if (!clip || clip.status !== "ready")
    return (
      <Progress
        status={clip?.status ?? "syncing"}
        footage={clip?.footage ?? []}
      />
    );
  return <Ready clip={clip} />;
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="page flex flex-1 flex-col pb-24 pt-6 md:pt-12">
      {children}
    </main>
  );
}

function Progress({
  status,
  footage,
}: {
  status: ClipStatus;
  footage: { status: FootageStatus }[];
}) {
  const done = footage.filter(
    (f) =>
      f.status === "synced" ||
      f.status === "unmatched" ||
      f.status === "failed",
  ).length;
  const note =
    footage.length === 0
      ? "Caut cele mai bune momente filmate de ceilalți."
      : done < footage.length
        ? `Pasul 1 din 2: pregătesc filmările tale (${done} din ${footage.length} gata). Durează cam 30 de secunde pe filmare.`
        : "Pasul 2 din 2: montez clipul și pun subtitrările. Încă vreo 20-30 de secunde.";

  const active = Math.max(
    0,
    STEPS.findIndex((s) => s.key.includes(status)),
  );
  const pct = ((active + 0.6) / STEPS.length) * 100;

  return (
    <Shell>
      <div className="flex max-w-[720px] flex-1 flex-col justify-center">
        <p className="label">
          Pasul {active + 1} din {STEPS.length}
        </p>
        <ol className="mt-6 flex flex-col gap-3" aria-live="polite">
          {STEPS.map((s, i) => (
            <li
              key={s.label}
              className={`h-display transition-opacity duration-200 ease-out ${
                i === active
                  ? "opacity-100"
                  : i < active
                    ? "opacity-40"
                    : "opacity-15"
              }`}
            >
              {s.label}
            </li>
          ))}
        </ol>
        <div className="mt-12 h-[2px] w-full overflow-hidden rounded-full bg-line">
          <div
            className="h-full bg-accent transition-[width] duration-700 ease-out"
            style={{ width: `${pct}%` }}
          />
        </div>
        <p className="mt-4 text-[13px] text-muted">{note} Nu închide pagina.</p>
      </div>
    </Shell>
  );
}

function Ready({ clip }: { clip: ClipState }) {
  const [checked, setChecked] = useState<boolean[]>(CHECKLIST.map(() => false));
  const [copied, setCopied] = useState<"caption" | "link" | null>(null);
  const [shareNote, setShareNote] = useState<string | null>(null);
  const [videoFailed, setVideoFailed] = useState(false);
  const fileRef = useRef<File | null>(null);

  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const link = clip.code ? `${origin}/r/${clip.code}` : "";
  const captionText = [clip.caption, clip.hashtags?.join(" ")]
    .filter(Boolean)
    .join("\n\n");
  const allChecked = checked.every(Boolean);

  // Phones share the file itself, so it is fetched ahead of the tap (iOS drops the
  // user activation if we download first). Laptops only download, and fetching the
  // whole file here would compete with the player on a slow connection.
  useEffect(() => {
    if (!clip.video_url || !window.matchMedia("(pointer: coarse)").matches)
      return;
    let cancelled = false;
    fetch(clip.video_url)
      .then((r) => (r.ok ? r.blob() : Promise.reject()))
      .then((blob) => {
        if (!cancelled)
          fileRef.current = new File([blob], "crowdcut.mp4", {
            type: "video/mp4",
          });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [clip.video_url]);

  async function copy(what: "caption" | "link") {
    try {
      await navigator.clipboard.writeText(
        what === "caption" ? captionText : link,
      );
      setCopied(what);
      setTimeout(() => setCopied(null), 1600);
    } catch {
      setShareNote("Nu pot copia automat. Ține apăsat pe text.");
    }
  }

  function download() {
    const url = clip.video_url ?? "";
    const a = document.createElement("a");
    // Supabase Storage answers "?download=" with Content-Disposition: attachment, so
    // the browser saves the file instead of opening it in a tab.
    a.href = url.startsWith("http")
      ? `${url}${url.includes("?") ? "&" : "?"}download=crowdcut.mp4`
      : url;
    a.download = "crowdcut.mp4";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setShareNote("Descărcarea a pornit. Clipul ajunge în Descărcări.");
  }

  async function share() {
    const file = fileRef.current;
    if (file && navigator.canShare?.({ files: [file] })) {
      try {
        // Caption goes on the clipboard too: TikTok ignores shared text.
        navigator.clipboard?.writeText(captionText).catch(() => {});
        await navigator.share({ files: [file], text: captionText });
        return;
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
      }
    }
    download();
  }

  const canShare = Boolean(clip.video_url) && allChecked;
  const angles = clip.angle_count ?? 1;
  const credits = clip.credits ?? [];

  return (
    <Shell>
      <Link
        href="/campanii"
        className="label inline-flex h-11 items-center self-start"
      >
        Campanii
      </Link>

      <div className="mt-4 grid gap-8 md:grid-cols-[minmax(0,340px)_1fr] md:gap-16">
        <div className="md:sticky md:top-28 md:self-start">
          <div className="relative mx-auto aspect-[9/16] w-full max-w-[340px] overflow-hidden rounded-card border border-line bg-surface animate-in">
            {clip.video_url && !videoFailed ? (
              <video
                src={clip.video_url}
                // The worker saves a still next to the video: something to look at while it loads.
                poster={
                  clip.video_url.startsWith("http")
                    ? clip.video_url.replace(/\.mp4$/, ".jpg")
                    : undefined
                }
                controls
                playsInline
                loop
                preload="metadata"
                onError={() => setVideoFailed(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full flex-col items-center justify-center px-8 text-center">
                <p className="font-display text-[22px] font-semibold tracking-tight">
                  {clip.hook_text}
                </p>
                <p className="mt-3 text-[13px] text-muted">
                  Previzualizarea apare după ce pornește workerul.
                </p>
              </div>
            )}
            {clip.demo && (
              <span className="tag absolute left-4 top-4">Demo</span>
            )}
          </div>
        </div>

        <div className="min-w-0 md:max-w-[560px]">
          <h1 className="h-display animate-in md:text-[40px]">
            E gata. E doar al tău.
          </h1>
          <div className="mt-5 flex flex-wrap gap-2">
            {angles > 1 && <span className="chip">{angles} unghiuri</span>}
            {(clip.crowd_count ?? 0) >= 2 && (
              <span className="tag">
                Filmat și de alți {clip.crowd_count} fani
              </span>
            )}
            {clip.segment_label && (
              <span className="tag">{clip.segment_label}</span>
            )}
            {clip.campaign_title && (
              <span className="tag">{clip.campaign_title}</span>
            )}
          </div>
          {clip.solo
            ? null
            : credits.length > 0 && (
                <p className="mt-4 text-[14px] text-muted">
                  Cu filmări de la{" "}
                  {credits
                    .slice(0, 4)
                    .map((h) => `@${h}`)
                    .join(", ")}
                  {credits.length > 4 ? ` și încă ${credits.length - 4}` : ""}.
                  Sunt creditați pe ecran.
                </p>
              )}
          <div className="mt-6" />

          {typeof clip.hook_score === "number" && (
            <div className="card mt-4 p-5">
              <div className="flex items-baseline justify-between">
                <p className="label">Scor hook</p>
                <p className="num text-[28px] font-semibold text-accent">
                  {clip.hook_score}
                </p>
              </div>
              {clip.score_reasons && clip.score_reasons.length > 0 && (
                <ul className="mt-3 flex flex-col gap-1 text-[13px] text-muted">
                  {clip.score_reasons.slice(0, 3).map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
              )}
              <p className="mt-3 text-[12px] text-muted">
                Estimare AI, nu o garanție de views.
              </p>
            </div>
          )}

          <section className="card mt-4 p-5">
            <div className="flex items-center justify-between">
              <p className="label">Caption</p>
              <button
                type="button"
                onClick={() => copy("caption")}
                className="btn-ghost h-11 px-4 text-[13px]"
              >
                {copied === "caption" ? "Copiat" : "Copiază"}
              </button>
            </div>
            <p className="mt-3 select-all">{clip.caption}</p>
            {clip.hashtags && (
              <p className="mt-3 select-all text-muted">
                {clip.hashtags.join(" ")}
              </p>
            )}
          </section>

          <section className="card mt-4 flex items-center justify-between gap-4 p-5">
            <div>
              <p className="label">Monede</p>
              <p className="mt-2 text-[14px] text-muted">
                Ai primit monede pentru aftermovie-ul ăsta. Le schimbi pe bilete
                și merch.
              </p>
            </div>
            <Link
              href="/shop"
              className="btn-ghost h-11 shrink-0 px-4 text-[13px]"
            >
              Shop
            </Link>
          </section>

          {/* Personal ticket links are switched off for now (lib/features.ts). */}
          {TICKET_LINKS && link && (
            <section className="card mt-4 p-5">
              <div className="flex items-center justify-between">
                <p className="label">Linkul tău de bilete</p>
                <button
                  type="button"
                  onClick={() => copy("link")}
                  className="btn-ghost h-11 px-4 text-[13px]"
                >
                  {copied === "link" ? "Copiat" : "Copiază"}
                </button>
              </div>
              <p className="mt-3 select-all break-all font-display text-[17px] tracking-tight">
                {link}
              </p>
              <p className="mt-2 text-[13px] text-muted">
                500 de puncte pentru fiecare bilet vândut prin el.
              </p>
            </section>
          )}

          {
            <section className="mt-10">
              <p className="label">Înainte să postezi</p>
              <ul className="mt-4 flex flex-col gap-3">
                {CHECKLIST.map((item, i) => (
                  <li key={item}>
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={checked[i]}
                      onClick={() =>
                        setChecked((c) => c.map((v, j) => (j === i ? !v : v)))
                      }
                      className={`card flex min-h-[60px] w-full items-center gap-4 px-5 text-left transition-colors duration-200 ease-out ${
                        checked[i] ? "border-ink" : ""
                      }`}
                    >
                      <span
                        aria-hidden
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition-colors duration-200 ease-out ${
                          checked[i] ? "bg-ink" : "border border-line"
                        }`}
                      >
                        {checked[i] && (
                          <svg
                            width="12"
                            height="10"
                            viewBox="0 0 12 10"
                            fill="none"
                          >
                            <path
                              d="M1 5l3.5 3.5L11 1.5"
                              stroke="#0A0A0B"
                              strokeWidth="2"
                              strokeLinecap="round"
                            />
                          </svg>
                        )}
                      </span>
                      <span>{item}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          }

          <div className="cta-spacer" />
          <div className="cta-bar">
            <div className="mx-auto max-w-[440px] md:mx-0 md:max-w-none">
              <button
                type="button"
                className="btn-primary"
                disabled={!canShare}
                onClick={share}
              >
                <span className="md:hidden">Postează clipul</span>
                <span className="hidden md:inline">Descarcă clipul</span>
              </button>
              <p
                className="mt-3 text-center text-[13px] text-muted"
                aria-live="polite"
              >
                {shareNote ??
                  (canShare
                    ? "Pe telefon se deschide direct meniul de share."
                    : TICKET_LINKS
                      ? "Bifează cele două de mai sus."
                      : "Bifează căsuța de mai sus.")}
              </p>
            </div>
          </div>
        </div>
      </div>
    </Shell>
  );
}
