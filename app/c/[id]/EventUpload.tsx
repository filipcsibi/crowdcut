"use client";

import { ChevronRight, Images, Upload } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { accountsAvailable, authHeaders } from "@/lib/auth-client";
import {
  readCreator,
  subscribeCreator,
  writeCreator,
} from "@/lib/creator-store";
import {
  type SourceMode,
  draftFiles,
  readDraft,
  setDraftFiles,
  writeDraft,
} from "@/lib/draft";
import { LOOKS, type LookId } from "@/lib/looks";
import { PHOTOS } from "@/lib/photos";
import { supabaseAnon } from "@/lib/supabase";
import {
  MAX_FILES,
  MAX_UPLOAD_MB,
  VIDEO_EXTENSIONS,
} from "@/lib/upload-limits";

type Phase = "idle" | "creating" | "uploading" | "starting";

const MODES: { id: SourceMode; name: string; blurb: string }[] = [
  {
    id: "own",
    name: "Doar ale mele",
    blurb: "Clip tăiat numai din ce ai filmat tu",
  },
  {
    id: "mix",
    name: "Mix",
    blurb: "Filmările tale plus ale altora și cele oficiale",
  },
  {
    id: "gallery",
    name: "Doar din galerie",
    blurb: "Nu urci nimic, alegem din ce au împărțit alții",
  },
];

function Check({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden
      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px] transition-colors duration-200 ease-out ${
        on ? "bg-ink" : "border border-line"
      }`}
    >
      {on && (
        <svg width="11" height="9" viewBox="0 0 12 10" fill="none">
          <path
            d="M1 5l3.5 3.5L11 1.5"
            stroke="#0A0A0B"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      )}
    </span>
  );
}

export function EventUpload({
  campaignId,
  eventTitle,
  eventPending,
}: {
  campaignId: string;
  eventTitle: string;
  eventPending: boolean;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  /** Artist or title per file, keyed by name + size. */
  const [titles, setTitles] = useState<Record<string, string>>({});
  const [dragging, setDragging] = useState(false);
  const [look, setLook] = useState<LookId>("cinematic");
  const [mode, setMode] = useState<SourceMode>("mix");
  const [picks, setPicks] = useState<string[]>([]);
  // Who is signed in on this device ("" = nobody).
  const me = useSyncExternalStore(
    subscribeCreator,
    () => readCreator()?.handle ?? "",
    () => "",
  );
  const [rights, setRights] = useState(false);
  const [share, setShare] = useState(true);
  const [phase, setPhase] = useState<Phase>("idle");
  const [sent, setSent] = useState(0);
  const [error, setError] = useState<string | null>(null);

  // Pick up what was chosen on the gallery and template pages.
  useEffect(() => {
    const draft = readDraft(campaignId);
    /* eslint-disable react-hooks/set-state-in-effect */
    setLook(draft.look);
    setMode(draft.mode);
    setPicks(draft.picks);
    setTitles(draft.titles);
    setFiles(draftFiles(campaignId));
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [campaignId]);

  function updateFiles(next: File[]) {
    setFiles(next);
    setDraftFiles(campaignId, next);
    // Uploading something while on "gallery only" means the fan wants it used.
    if (next.length > 0 && mode === "gallery") chooseMode("mix");
  }
  function chooseMode(next: SourceMode) {
    setMode(next);
    writeDraft(campaignId, { mode: next });
  }

  function add(list: FileList | null | undefined) {
    if (!list) return;
    setError(null);
    const next = [...files];
    for (const file of Array.from(list)) {
      const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
      if (!VIDEO_EXTENSIONS.includes(ext)) {
        setError("Merge doar cu video: MP4, MOV sau WEBM.");
        continue;
      }
      if (file.size > MAX_UPLOAD_MB * 1024 * 1024) {
        setError(
          `${file.name} e prea mare. Maximum ${MAX_UPLOAD_MB} MB pe filmare.`,
        );
        continue;
      }
      if (next.length >= MAX_FILES) {
        setError(`Poți urca maximum ${MAX_FILES} filmări odată.`);
        break;
      }
      if (!next.some((f) => f.name === file.name && f.size === file.size))
        next.push(file);
    }
    updateFiles(next);
    if (inputRef.current) inputRef.current.value = "";
  }

  // Without a database (static demo) there are no accounts and anyone can walk the flow.
  const signedIn = !accountsAvailable || me.length > 0;
  const busy = phase !== "idle";
  const usesFiles = mode !== "gallery" && files.length > 0;
  const missingOwn = mode === "own" && files.length === 0;
  const ready = signedIn && !missingOwn && (!usesFiles || rights) && !busy;
  const template = LOOKS.find((l) => l.id === look) ?? LOOKS[0];

  async function submit() {
    if (!ready) return;
    setError(null);
    setPhase("creating");
    try {
      const sending = usesFiles ? files : [];
      const res = await fetch("/api/submissions", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(await authHeaders()),
        },
        body: JSON.stringify({
          campaignId,
          look,
          mode,
          picks: mode === "own" ? [] : picks,
          handle: accountsAvailable ? undefined : "demo",
          files: sending.map((f) => ({
            name: f.name,
            size: f.size,
            title: titles[f.name + f.size]?.trim() || undefined,
          })),
          rights,
          share,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      writeCreator({
        handle: json.creator.handle,
        code: json.creator.code,
        secret: json.creator.secret,
      });

      // json.demo: static-data mode, nothing leaves the device.
      if (!json.demo && json.uploads.length > 0) {
        setPhase("uploading");
        const uploaded: string[] = [];
        for (let i = 0; i < json.uploads.length; i++) {
          const u = json.uploads[i] as {
            footageId: string;
            path: string;
            token: string;
          };
          const { error: uploadError } = await supabaseAnon()
            .storage.from("uploads")
            .uploadToSignedUrl(u.path, u.token, sending[i], {
              contentType: sending[i].type || "video/mp4",
            });
          if (!uploadError) uploaded.push(u.footageId);
          setSent(i + 1);
        }
        if (uploaded.length === 0) throw new Error("upload");
        setPhase("starting");
        const started = await fetch(`/api/submissions/${json.clipId}/start`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ uploaded }),
        });
        if (!started.ok) throw new Error("start");
      }
      setDraftFiles(campaignId, []);
      writeDraft(campaignId, { picks: [], titles: {} });
      router.push(`/clip/${json.clipId}`);
    } catch {
      setError("N-a mers. Verifică netul și mai încearcă o dată.");
      setPhase("idle");
      setSent(0);
    }
  }

  const cta =
    phase === "creating"
      ? "Pornesc..."
      : phase === "uploading"
        ? `Urc filmarea ${Math.min(sent + 1, files.length)} din ${files.length}...`
        : phase === "starting"
          ? "Pornesc montajul..."
          : "Fă-mi clipul";

  return (
    <>
      {eventPending && (
        <p className="pill-alert mb-6">
          Fără înregistrare oficială încă: clipul iese doar din filmările urcate
        </p>
      )}

      {/* 1. Footage: upload your own, or pick from the gallery */}
      <section>
        <p className="label">Filmări</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              add(e.dataTransfer.files);
            }}
            className={`flex min-h-[148px] flex-col justify-between rounded-card border border-dashed p-5 text-left transition-colors duration-200 ease-out ${
              dragging || files.length
                ? "border-ink"
                : "border-line hover:border-muted"
            }`}
          >
            <span className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-surface2">
              <Upload aria-hidden size={20} strokeWidth={1.75} />
            </span>
            <span>
              <span className="block font-display text-[18px] font-bold tracking-tight">
                {files.length
                  ? `${files.length} ${files.length === 1 ? "filmare urcată" : "filmări urcate"}`
                  : "Încarcă filmările tale"}
              </span>
              <span className="mt-1 block text-[13px] text-muted">
                Până la {MAX_FILES} · MP4, MOV, WEBM · {MAX_UPLOAD_MB} MB
                fiecare
              </span>
            </span>
          </button>

          <Link
            href={`/c/${campaignId}/galerie`}
            className={`flex min-h-[148px] flex-col justify-between rounded-card border p-5 transition-colors duration-200 ease-out ${
              picks.length ? "border-ink" : "border-line hover:border-muted"
            }`}
          >
            <span className="flex items-center justify-between">
              <span className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-surface2">
                <Images aria-hidden size={20} strokeWidth={1.75} />
              </span>
              <ChevronRight aria-hidden size={20} className="text-muted" />
            </span>
            <span>
              <span className="block font-display text-[18px] font-bold tracking-tight">
                {picks.length
                  ? `${picks.length} alese din galerie`
                  : "Alege din galerie"}
              </span>
              <span className="mt-1 block text-[13px] text-muted">
                Filmări împărțite de alți fani de la {eventTitle}
              </span>
            </span>
          </Link>
        </div>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.m4v,.webm"
          className="sr-only"
          onChange={(e) => add(e.target.files)}
        />

        {files.length > 0 && (
          <ul className="mt-3 flex flex-col gap-2">
            {files.map((f, i) => {
              const key = f.name + f.size;
              return (
                <li key={key} className="card px-4 py-3">
                  <div className="flex items-center justify-between gap-4">
                    <span className="min-w-0">
                      <span className="block truncate text-[14px] font-medium">
                        {f.name}
                      </span>
                      <span className="text-[12px] text-muted">
                        {(f.size / 1024 / 1024).toFixed(1)} MB
                        {phase === "uploading" &&
                          (i < sent
                            ? " · urcată"
                            : i === sent
                              ? " · se urcă"
                              : "")}
                      </span>
                    </span>
                    {!busy && (
                      <button
                        type="button"
                        onClick={() =>
                          updateFiles(files.filter((_, j) => j !== i))
                        }
                        className="flex h-11 shrink-0 items-center px-2 text-[13px] text-muted hover:text-ink"
                        aria-label={`Scoate ${f.name}`}
                      >
                        Scoate
                      </button>
                    )}
                  </div>
                  <label className="sr-only" htmlFor={`title-${i}`}>
                    Artist sau titlu pentru {f.name}
                  </label>
                  <input
                    id={`title-${i}`}
                    value={titles[key] ?? ""}
                    onChange={(e) => {
                      // Kept in the draft too: the field survives a trip to the gallery, the templates or sign-in.
                      const next = { ...titles, [key]: e.target.value };
                      setTitles(next);
                      writeDraft(campaignId, { titles: next });
                    }}
                    placeholder="Ce artist sau moment e în filmare?"
                    maxLength={80}
                    disabled={busy}
                    className="mt-2 h-11 w-full rounded-[10px] border border-line bg-surface2 px-3 text-[14px] outline-none placeholder:text-muted/60 focus:border-muted"
                  />
                </li>
              );
            })}
          </ul>
        )}
        {files.length > 0 && (
          <p className="mt-2 text-[12px] text-muted">
            Titlul apare în galerie și ajută lumea să-ți găsească filmarea.
          </p>
        )}
      </section>

      {/* 2. What the edit is made of */}
      <section className="mt-10">
        <p className="label">Din ce facem clipul</p>
        <div
          className="mt-4 grid gap-3 sm:grid-cols-3"
          role="radiogroup"
          aria-label="Din ce facem clipul"
        >
          {MODES.map((m) => {
            const active = mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => chooseMode(m.id)}
                className={`card px-4 py-3.5 text-left transition-colors duration-200 ease-out ${active ? "border-ink" : ""}`}
              >
                <span className="block font-display text-[16px] font-bold tracking-tight">
                  {m.name}
                </span>
                <span className="mt-1 block text-[12px] leading-snug text-muted">
                  {m.blurb}
                </span>
              </button>
            );
          })}
        </div>
        {missingOwn && (
          <p className="mt-3 text-[13px] text-alert">
            Pentru „Doar ale mele” trebuie să urci cel puțin o filmare.
          </p>
        )}
        {mode === "gallery" && files.length > 0 && (
          <p className="mt-3 text-[13px] text-muted">
            Filmările urcate nu vor fi folosite în modul „Doar din galerie”.
          </p>
        )}
      </section>

      {/* 3. Template: chosen on its own page */}
      <section className="mt-10">
        <p className="label">Template</p>
        <Link
          href={`/c/${campaignId}/template-uri`}
          className="card mt-4 flex items-center gap-4 p-3 pr-5 transition-colors duration-200 ease-out hover:border-muted"
        >
          <span className="relative block h-[88px] w-[64px] shrink-0 overflow-hidden rounded-[12px] bg-surface2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={PHOTOS.phones.url}
              alt=""
              className="h-full w-full object-cover"
              style={{ filter: template.css }}
            />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-display text-[18px] font-bold tracking-tight">
              {template.name}
            </span>
            <span className="mt-0.5 block text-[13px] text-muted">
              {template.blurb}
              {template.id === "fire" ? " · minimum 3 filmări" : ""}
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-1 text-[13px] font-semibold">
            Schimbă
            <ChevronRight aria-hidden size={18} />
          </span>
        </Link>
      </section>

      {usesFiles && (
        <section className="mt-8 flex flex-col gap-1">
          <button
            type="button"
            role="checkbox"
            aria-checked={rights}
            onClick={() => setRights((v) => !v)}
            className="flex min-h-[44px] items-center gap-3 text-left text-[14px]"
          >
            <Check on={rights} />
            Eu am filmat și am voie să folosesc filmările.
          </button>
          <button
            type="button"
            role="checkbox"
            aria-checked={share}
            onClick={() => setShare((v) => !v)}
            className="flex min-h-[44px] items-center gap-3 text-left text-[14px]"
          >
            <Check on={share} />
            <span>
              Filmările mele pot apărea în galerie și în clipurile altor fani de
              la {eventTitle}.
              <span className="block text-[13px] text-muted">
                Primești 25 de monede de fiecare dată și ești creditat pe ecran.
                Opțional.
              </span>
            </span>
          </button>
        </section>
      )}

      <div className="cta-spacer" />
      <div className="cta-bar">
        <div className="mx-auto max-w-[440px] md:mx-0 md:max-w-none">
          {error && (
            <p
              role="alert"
              className="mb-3 text-center text-[13px] text-alert md:text-left"
            >
              {error}
            </p>
          )}
          {signedIn ? (
            <button
              type="button"
              className="btn-primary"
              disabled={!ready}
              onClick={submit}
            >
              {cta}
            </button>
          ) : (
            <Link
              href={`/cont?next=${encodeURIComponent(`/c/${campaignId}`)}`}
              className="btn-primary"
            >
              Intră în cont ca să faci clipul
            </Link>
          )}
          {signedIn && me && (
            <p className="mt-3 text-center text-[13px] text-muted md:text-left">
              Clipul se face pe contul @{me}.
            </p>
          )}
        </div>
      </div>
    </>
  );
}
