"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "./Logo";
import { MyProfileLink } from "./MyProfileLink";
import { NavCoins } from "./NavCoins";

const TABS = [
  {
    href: "/",
    label: "Acasă",
    match: (p: string) => p === "/",
  },
  {
    href: "/campanii",
    label: "Campanii",
    match: (p: string) => p.startsWith("/campanii") || p.startsWith("/c/"),
  },
  {
    href: "/galerie",
    label: "Galerie",
    match: (p: string) => p.startsWith("/galerie"),
  },
  {
    href: "/shop",
    label: "Shop",
    match: (p: string) => p.startsWith("/shop"),
  },
  {
    href: "/board",
    label: "Clasament",
    match: (p: string) => p.startsWith("/board"),
  },
];

export function Nav() {
  const pathname = usePathname();
  // The leaderboard is a projector screen and the ticket page is a checkout: no site chrome.
  if (pathname.startsWith("/board") || pathname.startsWith("/r/")) return null;

  const tabs = (
    <nav aria-label="Principal" className="flex items-center gap-1">
      {TABS.map((t) => {
        const active = t.match(pathname);
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={active ? "page" : undefined}
            className={`flex h-11 items-center rounded-full px-3.5 font-display text-[13px] font-bold uppercase tracking-[0.06em] transition-colors duration-200 ease-out ${
              active ? "text-ink" : "text-muted hover:text-ink"
            }`}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <header className="sticky top-0 z-30 px-3 pt-3 md:px-6 md:pt-4">
      <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between rounded-full border border-line bg-[rgba(15,16,17,0.8)] pl-5 pr-2.5 backdrop-blur-md">
        <div className="flex items-center gap-6">
          <Link href="/" aria-label="CrowdCut, acasă">
            <Logo />
          </Link>
          <div className="hidden md:block">{tabs}</div>
        </div>
        <div className="flex items-center gap-2">
          <NavCoins />
          <MyProfileLink />
          <Link
            href="/campanii"
            className="btn-primary h-11 w-auto px-5 text-[13px]"
          >
            Urcă filmarea
          </Link>
        </div>
      </div>
      <div className="mx-auto mt-2 flex w-fit rounded-full border border-line bg-[rgba(15,16,17,0.8)] px-2 backdrop-blur-md md:hidden">
        {tabs}
      </div>
    </header>
  );
}
