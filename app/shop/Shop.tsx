"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Coin } from "@/components/Coin";
import { PrizeArt } from "@/components/PrizeArt";
import { SimBadge } from "@/components/SimBadge";
import { readCreator } from "@/lib/creator-store";
import type { ShopItem } from "@/lib/types";

type Wallet = {
  demo: boolean;
  handle: string | null;
  earned: number;
  spent: number;
  balance: number;
  simulated: boolean;
  owner: boolean;
  redemptions: {
    id: string;
    title: string;
    price: number;
    status: string;
    created_at: string;
  }[];
};

const KIND: Record<ShopItem["kind"], string> = {
  ticket: "Bilet",
  merch: "Merch",
  experience: "Experiență",
  cash: "Cash",
};

type Art = "shirt" | "mic" | "ticket" | "crown" | "sticker" | "cash";
/** Which drawing and which tint each prize gets. Unknown items fall back on their kind. */
const LOOK: Record<string, { art: Art; tint: string }> = {
  "sticker-pack": { art: "sticker", tint: "bg-[#262a33]" },
  tricou: { art: "shirt", tint: "bg-[#1f3324]" },
  soundcheck: { art: "mic", tint: "bg-[#3a2623]" },
  "bilet-o-zi": { art: "ticket", tint: "bg-[#3a321c]" },
  abonament: { art: "ticket", tint: "bg-[#3a321c]" },
  backstage: { art: "crown", tint: "bg-[#33283d]" },
  cash: { art: "cash", tint: "bg-[#1d3325]" },
};
const BY_KIND: Record<ShopItem["kind"], { art: Art; tint: string }> = {
  ticket: LOOK["bilet-o-zi"],
  merch: LOOK.tricou,
  experience: LOOK.soundcheck,
  cash: LOOK.cash,
};
const TILT = [
  "md:-rotate-[1deg]",
  "md:rotate-[0.75deg]",
  "md:-rotate-[0.5deg]",
];

const ERRORS: Record<string, string> = {
  not_enough_coins: "Nu ai destule monede pentru asta.",
  out_of_stock: "S-a terminat stocul.",
  coming_soon: "Încă nu e disponibil.",
  not_owner:
    "Poți cheltui monedele doar din browserul în care ți-ai făcut profilul.",
  demo: "Shop-ul se deschide după ce conectăm baza de date.",
};

const fmt = (n: number) => n.toLocaleString("ro-RO");

export function Shop({ items, live }: { items: ShopItem[]; live: boolean }) {
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [hasProfile, setHasProfile] = useState(true);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  const [stock, setStock] = useState<Record<string, number | null>>(() =>
    Object.fromEntries(items.map((i) => [i.id, i.stock])),
  );

  const load = useCallback(async () => {
    const me = readCreator();
    if (!me) return setHasProfile(false);
    const res = await fetch("/api/wallet", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ code: me.code, secret: me.secret }),
    }).catch(() => null);
    if (res?.ok) setWallet((await res.json()) as Wallet);
    else if (res?.status === 404) setHasProfile(false);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  async function redeem(item: ShopItem) {
    const me = readCreator();
    if (!me || busy) return;
    setBusy(true);
    setMessage(null);
    const res = await fetch("/api/shop/redeem", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        code: me.code,
        secret: me.secret ?? "00000000-0000-0000-0000-000000000000",
        itemId: item.id,
      }),
    }).catch(() => null);
    const json = res ? await res.json().catch(() => ({})) : {};
    if (res?.ok) {
      setMessage({
        ok: true,
        text: `${item.title} e al tău. Organizatorul te contactează pentru ridicare.`,
      });
      setStock((s) => ({
        ...s,
        [item.id]:
          s[item.id] === null ? null : Math.max(0, (s[item.id] ?? 1) - 1),
      }));
      await load();
    } else {
      setMessage({
        ok: false,
        text: ERRORS[json.error as string] ?? "N-a mers. Mai încearcă o dată.",
      });
    }
    setConfirming(null);
    setBusy(false);
  }

  const balance = wallet?.balance ?? 0;
  // The next thing worth saving for: the cheapest prize still out of reach.
  const next = items
    .filter(
      (i) =>
        !i.coming_soon &&
        i.price > balance &&
        (stock[i.id] === null || (stock[i.id] ?? 1) > 0),
    )
    .sort((a, b) => a.price - b.price)[0];

  return (
    <>
      <section className="card relative mt-6 overflow-hidden p-6 md:mt-8 md:p-8">
        <div
          className="pointer-events-none absolute right-6 top-4 hidden md:block"
          aria-hidden
        >
          <span
            className="absolute right-0 top-0 block"
            style={{
              animation: "cc-bob 2.6s ease-in-out infinite",
              ["--tilt" as string]: "-12deg",
            }}
          >
            <Coin size={84} />
          </span>
          <span
            className="absolute right-[92px] top-12 block"
            style={{
              animation: "cc-bob 3.1s ease-in-out 300ms infinite",
              ["--tilt" as string]: "14deg",
            }}
          >
            <Coin size={50} />
          </span>
          <span
            className="absolute right-[40px] top-[104px] block"
            style={{
              animation: "cc-bob 2.9s ease-in-out 600ms infinite",
              ["--tilt" as string]: "6deg",
            }}
          >
            <Coin size={32} />
          </span>
        </div>

        <p className="label">Soldul tău</p>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <p className="num text-[72px] font-bold leading-none text-[#FFC53D] md:text-[96px]">
            {fmt(balance)}
          </p>
          <p className="pb-2 text-muted md:pb-4">monede</p>
          {wallet?.simulated && <SimBadge className="mb-3 md:mb-5" />}
        </div>

        {next && (
          <div className="mt-5 max-w-[520px]">
            <div className="h-3 overflow-hidden rounded-full bg-surface2">
              <div
                className="h-full rounded-full bg-[#FFC53D] transition-[width] duration-700 ease-out"
                style={{
                  width: `${Math.max(3, Math.min(100, (balance / next.price) * 100))}%`,
                }}
              />
            </div>
            <p className="mt-2 text-[14px] text-muted">
              Încă{" "}
              <span className="font-semibold text-ink">
                {fmt(next.price - balance)}
              </span>{" "}
              până la {next.title.toLowerCase()}
            </p>
          </div>
        )}

        <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
          <Link href="/campanii" className="btn-primary h-12 w-auto">
            Câștigă monede
          </Link>
          <p className="text-[13px] text-muted">
            {!hasProfile
              ? "Intră în cont, fă primul aftermovie și primești 50."
              : wallet
                ? `${wallet.handle ? `@${wallet.handle} · ` : ""}${fmt(wallet.earned)} câștigate, ${fmt(wallet.spent)} cheltuite${wallet.simulated ? " · o parte din views simulate" : ""}`
                : ""}
          </p>
        </div>
      </section>

      {message && (
        <p
          role="status"
          className={`mt-4 ${message.ok ? "chip" : "pill-alert"}`}
        >
          {message.text}
        </p>
      )}

      <ul className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 lg:gap-7">
        {items.map((item, index) => {
          const left = stock[item.id];
          const soldOut = left !== null && left !== undefined && left <= 0;
          const short = item.price - balance;
          const canBuy =
            live &&
            hasProfile &&
            wallet !== null &&
            !item.coming_soon &&
            !soldOut &&
            short <= 0;
          const isConfirming = confirming === item.id;
          const look = LOOK[item.id] ?? BY_KIND[item.kind];
          const reach = Math.max(
            0,
            Math.min(100, (balance / item.price) * 100),
          );
          return (
            <li
              key={item.id}
              className={`animate-in flex flex-col rounded-[28px] border p-6 transition-transform duration-200 ease-out hover:rotate-0 hover:scale-[1.02] ${look.tint} ${TILT[index % TILT.length]} ${
                canBuy ? "border-[#FFC53D]" : "border-line"
              } ${item.coming_soon || soldOut ? "opacity-70" : ""}`}
              style={{ animationDelay: `${index * 60}ms` }}
            >
              <div className="flex items-start justify-between gap-3">
                <span
                  className="block"
                  style={{
                    animation: `cc-bob ${3 + (index % 3) * 0.3}s ease-in-out ${index * 150}ms infinite`,
                  }}
                >
                  <PrizeArt kind={look.art} size={148} />
                </span>
                <div className="flex flex-col items-end gap-2">
                  <span className="tag">{KIND[item.kind]}</span>
                  {item.coming_soon ? (
                    <span className="pill-alert">În curând</span>
                  ) : !hasProfile && live && !item.coming_soon && !soldOut ? (
                    <Link
                      href="/cont?next=%2Fshop"
                      className="btn-ghost h-12 w-full"
                    >
                      Intră în cont ca să-l iei
                    </Link>
                  ) : canBuy ? (
                    <span className="rounded-full bg-[#FFC53D] px-2.5 py-1 text-[11px] font-bold text-on-accent">
                      Îl poți lua
                    </span>
                  ) : left !== null && left !== undefined ? (
                    <span className="text-[12px] text-muted">
                      {soldOut ? "Stoc epuizat" : `${left} rămase`}
                    </span>
                  ) : null}
                </div>
              </div>

              <h2 className="mt-5 font-[family-name:var(--font-hero)] text-[32px] uppercase leading-[1.05]">
                {item.title}
              </h2>
              {item.subtitle && (
                <p className="mt-1.5 text-[14px] text-muted">{item.subtitle}</p>
              )}

              <p className="mt-5 flex items-center gap-2">
                <Coin size={28} />
                <span className="num text-[34px] font-bold leading-none">
                  {fmt(item.price)}
                </span>
              </p>
              {!item.coming_soon && !soldOut && short > 0 && (
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-[rgba(255,255,255,0.08)]">
                  <div
                    className="h-full rounded-full bg-[#FFC53D]"
                    style={{ width: `${Math.max(2, reach)}%` }}
                  />
                </div>
              )}

              <div className="mt-6 flex flex-1 flex-col justify-end">
                {isConfirming ? (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      className="btn-primary h-12 flex-1"
                      disabled={busy}
                      onClick={() => redeem(item)}
                    >
                      {busy ? "Se trimite..." : "Confirm"}
                    </button>
                    <button
                      type="button"
                      className="btn-ghost"
                      disabled={busy}
                      onClick={() => setConfirming(null)}
                    >
                      Renunț
                    </button>
                  </div>
                ) : canBuy ? (
                  <button
                    type="button"
                    className="btn-primary h-12"
                    onClick={() => {
                      setMessage(null);
                      setConfirming(item.id);
                    }}
                  >
                    Ia-l cu monede
                  </button>
                ) : (
                  <p className="flex h-12 items-center justify-center rounded-full border border-line text-[13px] font-semibold text-muted">
                    {item.coming_soon
                      ? "În curând"
                      : soldOut
                        ? "Stoc epuizat"
                        : !live
                          ? "Disponibil în curând"
                          : `Îți mai trebuie ${fmt(short)}`}
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      {wallet?.owner && wallet.redemptions.length > 0 && (
        <section className="mt-12">
          <p className="label">Ce ai luat</p>
          <ul className="mt-4 flex flex-col gap-2">
            {wallet.redemptions.map((r) => (
              <li
                key={r.id}
                className="card flex items-center justify-between gap-4 px-5 py-4"
              >
                <span className="font-medium">{r.title}</span>
                <span className="flex items-center gap-1.5 text-[13px] text-muted">
                  <Coin size={16} />
                  {fmt(r.price)} ·{" "}
                  {r.status === "fulfilled" ? "predat" : "în așteptare"}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="mt-10 max-w-[64ch] text-[13px] text-muted">
        Premiile din acest demo sunt exemple: organizatorul le stabilește pe
        cele reale. Views-urile nu sunt urmărite pe platforme în această
        versiune, deci monedele din views sunt simulate și marcate ca atare.
      </p>
    </>
  );
}
