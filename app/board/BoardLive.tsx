"use client";

import confetti from "canvas-confetti";
import { useCallback, useEffect, useRef, useState } from "react";
import { SimBadge } from "@/components/SimBadge";
import { TICKET_LINKS } from "@/lib/features";
import { supabaseAnon } from "@/lib/supabase";
import type { LeaderboardRow } from "@/lib/types";

async function fetchRows(): Promise<LeaderboardRow[]> {
  const { data } = await supabaseAnon()
    .from("leaderboard")
    .select("*")
    .order("points", { ascending: false })
    .order("tickets", { ascending: false })
    .limit(8);
  return (data ?? []) as LeaderboardRow[];
}

export function BoardLive({
  initialRows,
  qrSvg,
  joinUrl,
  live,
}: {
  initialRows: LeaderboardRow[];
  qrSvg: string;
  joinUrl: string;
  live: boolean;
}) {
  const [rows, setRows] = useState(initialRows);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const refresh = useCallback(async () => {
    const next = await fetchRows();
    setRows(next);
    return next;
  }, []);

  useEffect(() => {
    if (!live) return;
    const db = supabaseAnon();
    const channel = db
      .channel("board")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "sales" },
        async (payload) => {
          const creatorId = (payload.new as { creator_id: string }).creator_id;
          // The webhook recomputes points right after the insert: give it a beat.
          await new Promise((r) => setTimeout(r, 400));
          const next = await refresh();
          const handle = next.find((r) => r.id === creatorId)?.handle;
          setToast(
            handle ? `@${handle} a vândut un bilet` : "Încă un bilet vândut",
          );
          clearTimeout(toastTimer.current);
          toastTimer.current = setTimeout(() => setToast(null), 5000);
          const colors = ["#76F44F", "#F5F5F2"];
          confetti({
            particleCount: 140,
            spread: 100,
            origin: { y: 0.3 },
            colors,
            disableForReducedMotion: true,
          });
          setTimeout(
            () =>
              confetti({
                particleCount: 80,
                spread: 140,
                origin: { y: 0.2 },
                colors,
                disableForReducedMotion: true,
              }),
            250,
          );
        },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "creators" },
        () => {
          refresh();
        },
      )
      .subscribe();

    // Safety net if the socket drops on venue wifi.
    const poll = setInterval(refresh, 15000);
    return () => {
      clearInterval(poll);
      clearTimeout(toastTimer.current);
      db.removeChannel(channel);
    };
  }, [live, refresh]);

  const anySimulated = rows.some((r) => r.has_simulated);

  return (
    <main className="flex min-h-screen w-full flex-col px-[4vw] py-[4vh]">
      <header className="flex items-end justify-between">
        <div>
          <p className="label text-[clamp(12px,1vw,18px)]">
            Campanii CrowdCut · Live
          </p>
          <h1 className="mt-[1.5vh] font-display text-[clamp(36px,5.5vw,104px)] font-semibold leading-none tracking-[-0.04em]">
            Clasament
          </h1>
        </div>
        <div className="flex items-center gap-[1.5vw]">
          <div className="text-right">
            <p className="label text-[clamp(11px,0.9vw,16px)]">
              Scanează și intră
            </p>
            <p className="mt-2 font-display text-[clamp(14px,1.4vw,26px)] tracking-tight">
              {joinUrl}
            </p>
          </div>
          <div
            aria-label="Cod QR către CrowdCut"
            role="img"
            className="h-[clamp(88px,9vw,168px)] w-[clamp(88px,9vw,168px)] rounded-[12px] bg-ink p-[8px] [&>svg]:h-full [&>svg]:w-full"
            dangerouslySetInnerHTML={{ __html: qrSvg }}
          />
        </div>
      </header>

      <div className="mt-[4vh] grid grid-cols-[6vw_1fr_14vw_16vw] items-center border-b border-line pb-[1.2vh]">
        <span className="label text-[clamp(11px,0.9vw,16px)]">Loc</span>
        <span className="label text-[clamp(11px,0.9vw,16px)]">Creator</span>
        <span className="label text-right text-[clamp(11px,0.9vw,16px)]">
          {TICKET_LINKS ? "Bilete" : "Clipuri"}
        </span>
        <span className="label text-right text-[clamp(11px,0.9vw,16px)]">
          Monede
        </span>
      </div>

      {rows.length === 0 ? (
        <div className="flex flex-1 items-center">
          <p className="font-display text-[clamp(28px,4vw,72px)] font-semibold tracking-[-0.03em] text-muted">
            Încă nimeni. Fii primul.
          </p>
        </div>
      ) : (
        <ol className="flex flex-1 flex-col">
          {rows.map((r, i) => (
            <li
              key={r.id}
              className="grid flex-1 max-h-[10vh] grid-cols-[6vw_1fr_14vw_16vw] items-center border-b border-line"
            >
              <span
                className={`num text-[clamp(20px,3vw,56px)] font-semibold ${i === 0 ? "text-accent" : "text-muted"}`}
              >
                {i + 1}
              </span>
              <span className="truncate font-display text-[clamp(20px,3vw,56px)] font-semibold tracking-[-0.03em]">
                @{r.handle}
              </span>
              <span className="num text-right text-[clamp(24px,3.6vw,68px)] font-semibold text-accent">
                {TICKET_LINKS ? r.tickets : r.clips}
              </span>
              <span className="num flex items-center justify-end gap-[0.8vw] text-right text-[clamp(24px,3.6vw,68px)] font-semibold">
                {r.has_simulated && <SimBadge />}
                {r.points.toLocaleString("ro-RO")}
              </span>
            </li>
          ))}
        </ol>
      )}

      <footer className="mt-[2vh] flex items-center justify-between text-[clamp(11px,0.9vw,16px)] text-muted">
        <span>
          50 de monede pentru primul aftermovie · 25 când filmarea ta apare în
          clipul altcuiva
        </span>
        {anySimulated && (
          <span>SIMULARE: views-urile marcate sunt simulate, nu reale.</span>
        )}
      </footer>

      {toast && (
        <div
          role="status"
          className="fixed left-1/2 top-[5vh] -translate-x-1/2 animate-in rounded-full bg-accent px-[2.5vw] py-[1.6vh] font-display text-[clamp(18px,2.2vw,40px)] font-semibold tracking-tight text-on-accent"
        >
          {toast}
        </div>
      )}
    </main>
  );
}
