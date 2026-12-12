"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { readCreator, subscribeCreator } from "@/lib/creator-store";
import { Coin } from "./Coin";

/** The signed-in fan's coin balance, in the header. Links to the shop. */
export function NavCoins() {
  const pathname = usePathname();
  const code = useSyncExternalStore(
    subscribeCreator,
    () => readCreator()?.code ?? "",
    () => "",
  );
  const [balance, setBalance] = useState<number | null>(null);

  // Re-read on every page change: a finished clip or a redeemed prize moves the balance.
  useEffect(() => {
    if (!code) return;
    let cancelled = false;
    fetch("/api/wallet", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ code, secret: readCreator()?.secret }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((w: { balance?: number } | null) => {
        if (!cancelled && w && typeof w.balance === "number")
          setBalance(w.balance);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [code, pathname]);

  if (!code || balance === null) return null;
  return (
    <Link
      href="/shop"
      aria-label={`${balance} monede. Deschide shop-ul`}
      className="flex h-11 items-center gap-2 rounded-full border border-line px-3.5 transition-colors duration-200 ease-out hover:border-[#FFC53D]"
    >
      <Coin size={20} />
      <span className="num text-[14px] font-bold text-[#FFC53D]">
        {balance.toLocaleString("ro-RO")}
      </span>
    </Link>
  );
}
