"use client";

import {
  AudioWaveform,
  Coins,
  Drum,
  Layers,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Coin } from "@/components/Coin";
import { PrizeArt } from "@/components/PrizeArt";
import { PHOTOS } from "@/lib/photos";

/**
 * The product, shown four ways. Each tab is its own scene, in the spirit of a
 * feature tour: what goes in, what comes out. Pictures are stock photos and the
 * numbers are examples: the caption under the demo says so.
 */
const TABS: { id: string; label: string; icon: LucideIcon }[] = [
  {
    id: "multicam",
    label: "Multicam",
    icon: Layers,
  },
  {
    id: "sync",
    label: "Sincronizare",
    icon: AudioWaveform,
  },
  {
    id: "beat",
    label: "Pe beat",
    icon: Drum,
  },
  {
    id: "coins",
    label: "Monede",
    icon: Coins,
  },
];

const ANGLES = [
  { who: "TU", sub: "telefonul tău", photo: PHOTOS.phones.url },
  { who: "@ana", sub: "din stânga scenei", photo: PHOTOS.stageTall.url },
  { who: "OFICIAL", sub: "camera principală", photo: PHOTOS.stageWide.url },
  { who: "@dan", sub: "din mulțime", photo: PHOTOS.stageTall.url },
];

const WAVE = [
  5, 9, 14, 8, 12, 18, 10, 6, 13, 20, 16, 9, 7, 12, 17, 22, 14, 8, 11, 15, 19,
  12, 7, 10, 16, 21, 13, 9, 6, 11, 15, 10, 8, 13, 18, 12, 7, 9, 14, 10,
];

function Phone({
  photo,
  className = "",
  children,
}: {
  photo: string;
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <div
      className={`relative aspect-[9/16] overflow-hidden rounded-[18px] border border-line bg-surface2 ${className}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={photo}
        alt=""
        className="cc-drift absolute inset-0 h-full w-full object-cover"
      />
      <div className="absolute inset-0 bg-[rgba(15,16,17,0.25)]" />
      {children}
    </div>
  );
}

function Wave({
  picked,
  className = "",
}: {
  picked?: (i: number) => boolean;
  className?: string;
}) {
  return (
    <div className={`flex items-center gap-[2px] ${className}`} aria-hidden>
      {WAVE.map((h, i) => (
        <span
          key={i}
          className={`w-full rounded-full ${picked?.(i) ? "bg-accent" : "bg-[#3a3b40]"}`}
          style={{ height: `${Math.round((h / 22) * 100)}%` }}
        />
      ))}
    </div>
  );
}

/** One phone that cuts between cameras, with the angle list on the left. */
function Multicam() {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setI((v) => (v + 1) % ANGLES.length), 1300);
    return () => clearInterval(t);
  }, []);
  const angle = ANGLES[i];

  return (
    <div className="grid h-full grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-4 md:gap-7">
      <ul className="flex flex-col gap-2">
        {ANGLES.map((a, k) => (
          <li
            key={a.who}
            className={`rounded-[12px] border px-3 py-2 transition-colors duration-200 ease-out md:px-4 md:py-2.5 ${
              k === i ? "border-ink bg-surface2" : "border-line"
            }`}
          >
            <span
              className={`block text-[12px] font-bold md:text-[14px] ${k === i ? "text-ink" : "text-muted"}`}
            >
              {a.who}
            </span>
            <span className="hidden text-[11px] text-muted md:block">
              {a.sub}
            </span>
          </li>
        ))}
      </ul>

      <Phone photo={angle.photo} className="h-[270px] md:h-[420px]">
        {/* A new key restarts the animation: every camera change reads as a cut. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          key={i}
          src={angle.photo}
          alt=""
          className="absolute inset-0 h-full w-full object-cover"
          style={{ animation: "cc-cut 220ms ease-out both" }}
        />
        <span className="absolute inset-x-3 top-4 rounded-[8px] bg-ink px-2 py-1.5 text-center text-[11px] font-bold leading-tight text-on-accent md:text-[13px]">
          Momentul meu, din 4 unghiuri
        </span>
        <span className="absolute bottom-3 left-3 rounded-full bg-[rgba(15,16,17,0.85)] px-2.5 py-1 text-[11px] font-bold">
          {angle.who}
        </span>
      </Phone>

      <ul className="flex flex-col gap-5 md:gap-7">
        {[
          ["4", "unghiuri în clip"],
          ["23", "de fani au filmat momentul"],
          ["0", "minute de editat"],
        ].map(([k, t]) => (
          <li key={t}>
            <span className="num block text-[26px] font-bold leading-none md:text-[38px]">
              {k}
            </span>
            <span className="mt-1 block text-[11px] text-muted md:text-[13px]">
              {t}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Loose phone clips on the left, the same clips locked to the show's timeline on the right. */
function Sync() {
  const tracks = [
    { name: "OFICIAL", left: 0, width: 100, own: false },
    { name: "TU", left: 34, width: 30, own: true },
    { name: "@ana", left: 24, width: 28, own: false },
    { name: "@dan", left: 50, width: 34, own: false },
  ];
  return (
    <div className="grid h-full grid-cols-[auto_auto_minmax(0,1fr)] items-center gap-4 md:gap-6">
      <div className="flex flex-col gap-2 md:gap-3">
        {ANGLES.filter((a) => a.who !== "OFICIAL").map((a, k) => (
          <div key={a.who} className="flex items-center gap-2 md:gap-3">
            <Phone
              photo={a.photo}
              className="h-[74px] rounded-[10px] md:h-[104px] md:rounded-[12px]"
            >
              <span className="absolute left-1.5 top-1.5 rounded-[5px] bg-[rgba(15,16,17,0.85)] px-1.5 py-0.5 text-[8px] font-bold md:text-[9px]">
                BRUT
              </span>
            </Phone>
            <div className="hidden md:block">
              <p className="text-[12px] font-bold">{a.who}</p>
              <p className="text-[11px] text-muted">
                {["0:14", "0:11", "0:17"][k]}
              </p>
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-col items-center gap-2">
        <span className="h-10 w-px border-l border-dashed border-line md:h-16" />
        <span className="flex h-11 w-11 items-center justify-center rounded-[14px] bg-accent text-on-accent md:h-14 md:w-14">
          <AudioWaveform aria-hidden size={24} strokeWidth={2} />
        </span>
        <span className="h-10 w-px border-l border-dashed border-line md:h-16" />
      </div>

      <div className="card p-3 md:p-5">
        <p className="label">Cronologia show-ului</p>
        <div className="relative mt-4 flex flex-col gap-1.5 md:gap-2">
          {tracks.map((t, k) => (
            <div
              key={t.name}
              className="relative h-6 rounded-full bg-surface2 md:h-8"
            >
              <div
                className={`absolute inset-y-0 flex items-center rounded-full px-2.5 text-[9px] font-bold md:text-[11px] ${
                  t.own ? "bg-ink text-on-accent" : "bg-[#3a3b40] text-ink"
                }`}
                style={{
                  left: `${t.left}%`,
                  width: `${t.width}%`,
                  animation: `cc-slide-in 420ms ease-out ${k * 120}ms both`,
                  ["--from" as string]: k % 2 ? "28px" : "-28px",
                }}
              >
                {t.name}
              </div>
            </div>
          ))}
          <span
            aria-hidden
            className="absolute -bottom-1 -top-1 w-[2px] rounded-full bg-accent"
            style={{ animation: "cc-playhead 3.6s linear infinite" }}
          />
        </div>
        <Wave className="mt-4 h-8" picked={(i) => i >= 13 && i <= 26} />
        <p className="mt-3 text-[11px] text-muted md:text-[12px]">
          Aceeași secundă, găsită în fiecare filmare după sunet.
        </p>
      </div>
    </div>
  );
}

/**
 * The show's recording with three moments marked, and the two clips cut from
 * them. One clip is "playing" at a time: its marker lights up, its border turns
 * green and its caption fills in word by word.
 */
const CLIPS = [
  {
    photo: PHOTOS.phones.url,
    hook: "Stai până la drop",
    words: ["toată", "plaja", "sare"],
  },
  {
    photo: PHOTOS.stageTall.url,
    hook: "Aici a explodat tot",
    words: ["mâinile", "sus", "acum"],
  },
];
const MARKS = [8, 24];

function Beat() {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // 126 BPM: a beat every 476 ms. Four beats per clip: three words, then the cut.
    const t = setInterval(() => setTick((v) => v + 1), 476);
    return () => clearInterval(t);
  }, []);
  const active = Math.floor(tick / 4) % CLIPS.length;
  const word = tick % 4;

  return (
    <div className="grid h-full items-center gap-5 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:gap-7">
      <div>
        <div className="relative aspect-video overflow-hidden rounded-[16px] border border-line bg-surface2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={PHOTOS.stageWide.url}
            alt=""
            className="cc-drift absolute inset-0 h-full w-full object-cover"
          />
          <span className="tag absolute left-2 top-2 text-[10px] md:text-[12px]">
            Înregistrarea show-ului
          </span>
        </div>
        <div className="relative mt-3 pb-5">
          <Wave
            className="h-9"
            picked={(i) =>
              MARKS.some((m, k) => k === active && i >= m && i <= m + 3)
            }
          />
          {MARKS.map((m, k) => (
            <span
              key={m}
              aria-hidden
              className={`absolute top-[-4px] flex h-[44px] items-end justify-center rounded-[6px] border transition-colors duration-200 ease-out ${
                k === active ? "border-accent" : "border-line"
              }`}
              style={{
                left: `${(m / WAVE.length) * 100 - 0.8}%`,
                width: `${(4 / WAVE.length) * 100 + 1.6}%`,
              }}
            >
              <span
                className={`translate-y-5 text-[10px] font-bold ${k === active ? "text-accent" : "text-muted"}`}
              >
                {k + 1}
              </span>
            </span>
          ))}
        </div>
        <p className="mt-1 text-[11px] text-muted md:text-[12px]">
          126 BPM · tăietură la fiecare 4 bătăi, la 2 pe drop
        </p>
      </div>

      <div className="flex items-center gap-2 md:gap-3">
        {CLIPS.map((c, k) => {
          const on = k === active;
          return (
            <div
              key={c.hook}
              className={`relative aspect-[9/16] min-w-0 flex-1 overflow-hidden rounded-[16px] border-2 bg-surface2 transition-[border-color,transform] duration-200 ease-out ${
                on ? "scale-[1.04] border-accent" : "border-transparent"
              }`}
            >
              {/* The playing clip pulses on every beat. */}
              <div
                className="absolute inset-0"
                style={
                  on
                    ? { animation: "cc-beat 476ms ease-out infinite" }
                    : undefined
                }
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={c.photo}
                  alt=""
                  className="cc-drift h-full w-full object-cover"
                />
              </div>
              <div
                className={`absolute inset-0 transition-colors duration-200 ease-out ${on ? "bg-transparent" : "bg-[rgba(15,16,17,0.5)]"}`}
              />
              <span className="absolute inset-x-1.5 top-3 rounded-[7px] bg-ink px-1 py-1 text-center text-[8px] font-bold leading-tight text-on-accent md:inset-x-2.5 md:top-4 md:py-1.5 md:text-[12px]">
                {c.hook}
              </span>
              <span className="absolute inset-x-1 bottom-[22%] text-center font-display text-[10px] font-bold uppercase leading-tight md:text-[16px]">
                {c.words.map((w, j) => (
                  <span
                    key={w}
                    className={
                      on && j === word
                        ? "text-accent"
                        : on && j < word
                          ? "text-ink"
                          : "text-ink/40"
                    }
                  >
                    {w}{" "}
                  </span>
                ))}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** The wallet on the left, what the coins buy on the right. */
const PRIZES = [
  { title: "Tricou oficial", price: "600", art: "shirt", tint: "bg-[#1f3324]" },
  {
    title: "Acces la soundcheck",
    price: "1.200",
    art: "mic",
    tint: "bg-[#3a2623]",
  },
  {
    title: "Bilet de o zi",
    price: "2.000",
    art: "ticket",
    tint: "bg-[#3a321c]",
  },
  { title: "Backstage", price: "9.000", art: "crown", tint: "bg-[#33283d]" },
] as const;

function CoinsScene() {
  return (
    <div className="grid h-full items-center gap-4 md:grid-cols-[minmax(0,4fr)_minmax(0,6fr)] md:gap-6">
      <div className="card relative flex h-full flex-col justify-between overflow-hidden p-4 md:p-6">
        {/* Loose coins drifting in the corner */}
        <div
          className="pointer-events-none absolute right-3 top-3 md:right-5 md:top-5"
          aria-hidden
        >
          <span
            className="absolute right-0 top-0 block"
            style={{
              animation: "cc-bob 2.6s ease-in-out infinite",
              ["--tilt" as string]: "-12deg",
            }}
          >
            <Coin size={40} />
          </span>
          <span
            className="absolute right-9 top-8 block"
            style={{
              animation: "cc-bob 3.1s ease-in-out 300ms infinite",
              ["--tilt" as string]: "14deg",
            }}
          >
            <Coin size={24} />
          </span>
        </div>

        <div>
          <p className="label">Soldul tău</p>
          <p className="mt-3 flex items-end gap-2">
            <span className="num text-[44px] font-bold leading-none text-[#FFC53D] md:text-[58px]">
              520
            </span>
            <span className="pb-1.5 text-[13px] text-muted md:pb-3">
              monede
            </span>
          </p>
          <div className="mt-5 h-2.5 overflow-hidden rounded-full bg-surface2">
            <div className="h-full w-[86%] rounded-full bg-[#FFC53D]" />
          </div>
          <p className="mt-2 text-[12px] text-muted md:text-[13px]">
            Încă 80 până la tricoul oficial
          </p>
        </div>
        <ul className="mt-4 hidden flex-col gap-2 md:flex">
          {[
            ["+50", "primul tău aftermovie"],
            ["+25", "ai apărut în clipul lui @ana"],
            ["+20", "al doilea aftermovie"],
          ].map(([n, t], k) => (
            <li
              key={k}
              className="flex items-center gap-2.5 rounded-[10px] bg-surface2 px-3 py-2 text-[13px]"
              style={{
                animation: `cc-slide-in 360ms ease-out ${k * 110}ms both`,
              }}
            >
              <Coin size={18} className="shrink-0" />
              <span className="num w-8 shrink-0 font-bold text-[#FFC53D]">
                {n}
              </span>
              <span className="truncate text-muted">{t}</span>
            </li>
          ))}
        </ul>
      </div>

      <ul className="grid h-full grid-cols-2 gap-2 md:gap-3">
        {PRIZES.map((p, k) => (
          <li
            key={p.title}
            className={`flex min-h-[120px] flex-col justify-between rounded-[18px] border p-3 md:p-4 ${p.tint} ${k === 0 ? "border-[#FFC53D]" : "border-line"}`}
            style={{
              animation: `cc-slide-in 380ms ease-out ${k * 90}ms both`,
              ["--from" as string]: "20px",
            }}
          >
            <div className="flex items-start justify-between">
              <span
                className="block"
                style={{
                  animation: `cc-bob ${3 + k * 0.3}s ease-in-out ${k * 200}ms infinite`,
                }}
              >
                <PrizeArt kind={p.art} size={96} />
              </span>
              {k === 0 && (
                <span className="rounded-full bg-[#FFC53D] px-2 py-1 text-[10px] font-bold text-on-accent">
                  aproape
                </span>
              )}
            </div>
            <div>
              <p className="font-display text-[13px] font-bold leading-tight md:text-[17px]">
                {p.title}
              </p>
              <p className="mt-1.5 flex items-center gap-1.5 text-[12px] md:text-[14px]">
                <Coin size={16} />
                <span className="num font-bold">{p.price}</span>
              </p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function HeroDemo() {
  const [active, setActive] = useState(0);
  // "?demo=sync" opens a given scene: handy for sharing a link to one feature.
  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get("demo");
    const index = TABS.findIndex((t) => t.id === wanted);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (index > 0) setActive(index);
  }, []);
  const tab = TABS[active];

  return (
    <div>
      <div
        role="tablist"
        aria-label="Ce face CrowdCut"
        className="mx-auto flex w-fit max-w-full gap-1 overflow-x-auto rounded-full border border-line bg-surface p-1.5 lg:mx-0"
      >
        {TABS.map((t, i) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={i === active}
            onClick={() => setActive(i)}
            className={`flex h-11 shrink-0 items-center gap-2 rounded-full px-4 font-display text-[13px] font-bold uppercase tracking-[0.06em] transition-colors duration-200 ease-out md:px-5 ${
              i === active
                ? "bg-ink text-on-accent"
                : "text-muted hover:text-ink"
            }`}
          >
            <t.icon aria-hidden size={16} strokeWidth={2} />
            {t.label}
          </button>
        ))}
      </div>

      {/* A fixed height keeps the page from jumping when the scene changes. */}
      <div
        key={tab.id}
        role="tabpanel"
        className="mt-6 h-[320px] animate-in md:h-[430px]"
      >
        {active === 0 && <Multicam />}
        {active === 1 && <Sync />}
        {active === 2 && <Beat />}
        {active === 3 && <CoinsScene />}
      </div>
    </div>
  );
}
