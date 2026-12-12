"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { readCreator, subscribeCreator } from "@/lib/creator-store";

/** "@name" when signed in, "Intră în cont" otherwise. */
export function MyProfileLink() {
  const raw = useSyncExternalStore(
    subscribeCreator,
    () => {
      const c = readCreator();
      return c ? `${c.code}|${c.handle}` : "";
    },
    () => "",
  );
  const [code, handle] = raw.split("|");
  if (!code) {
    return (
      <Link
        href="/cont"
        className="btn-ghost hidden h-11 px-5 text-[13px] sm:inline-flex"
      >
        Intră în cont
      </Link>
    );
  }
  return (
    <Link
      href={`/me/${code}`}
      className="btn-ghost hidden h-11 max-w-[180px] px-5 text-[13px] normal-case tracking-normal sm:inline-flex"
    >
      <span className="truncate">@{handle}</span>
    </Link>
  );
}
