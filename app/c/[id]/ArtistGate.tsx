"use client";

import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import type { Artist } from "@/lib/static-data";

const key = (campaignId: string) => `cc_artist_${campaignId}`;
const CHANGED = "cc-artist";
const subscribe = (notify: () => void) => {
  window.addEventListener(CHANGED, notify);
  return () => window.removeEventListener(CHANGED, notify);
};
function read(campaignId: string): string | null {
  try {
    return window.sessionStorage.getItem(key(campaignId));
  } catch {
    return null; // private mode: the URL still carries the choice
  }
}
function remember(campaignId: string, artistId: string | null) {
  try {
    if (artistId) window.sessionStorage.setItem(key(campaignId), artistId);
    else window.sessionStorage.removeItem(key(campaignId));
  } catch {
    // private mode
  }
  window.dispatchEvent(new Event(CHANGED));
}
// Same lean as the campaign cards: each one straightens when you point at it.
const TILT = [
  "md:-rotate-[1.5deg]",
  "md:rotate-[1deg]",
  "md:-rotate-[0.75deg]",
];

/**
 * First step of an artist campaign: pick the artist, then the usual upload flow.
 * The choice rides in the URL and is remembered for the tab, so coming back from
 * the gallery or the template page does not ask again.
 */
export function ArtistGate({
  campaignId,
  artists,
  initial,
  children,
}: {
  campaignId: string;
  artists: Artist[];
  /** Artist id from the URL, when there is one */
  initial: string | null;
  children: ReactNode;
}) {
  // undefined on the server and while hydrating: the tab's memory is not known yet.
  const stored = useSyncExternalStore(
    subscribe,
    () => read(campaignId),
    () => undefined,
  );
  const ready = initial !== null || stored !== undefined;

  useEffect(() => {
    if (initial) remember(campaignId, initial);
  }, [campaignId, initial]);

  // Back from the gallery or the template page the URL has no artist: put it back,
  // so the page around the flow knows who was chosen.
  const remembered =
    !initial && stored ? artists.find((a) => a.id === stored) : undefined;
  const router = useRouter();
  useEffect(() => {
    if (remembered)
      router.replace(`/c/${campaignId}?artist=${remembered.id}`, {
        scroll: false,
      });
  }, [campaignId, remembered, router]);

  if (!ready || remembered) return <div className="min-h-[60vh]" aria-hidden />;
  if (initial) return <>{children}</>;

  return (
    <section>
      <Link
        href="/campanii"
        className="label mb-4 inline-flex h-11 items-center"
      >
        Toate campaniile
      </Link>
      <h2 className="h-display md:text-[44px]">
        Pe cine ai <span className="text-accent">filmat</span>?
      </h2>
      <p className="mt-3 max-w-[52ch] text-muted">
        Alegi artistul și urci ce ai filmat la el. Restul e la fel: template,
        aftermovie, monede.
      </p>

      <ul className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 lg:gap-7">
        {artists.map((a, i) => (
          <li
            key={a.id}
            className="animate-in"
            style={{ animationDelay: `${i * 70}ms` }}
          >
            <Link
              href={`/c/${campaignId}?artist=${a.id}`}
              scroll
              className={`group relative block aspect-[3/4] overflow-hidden rounded-[28px] border border-line bg-surface transition-transform duration-200 ease-out hover:rotate-0 hover:scale-[1.02] hover:border-ink ${TILT[i % TILT.length]}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={a.photo}
                alt=""
                className="absolute inset-0 h-full w-full object-cover grayscale transition-[filter,transform] duration-200 ease-out group-hover:scale-105 group-hover:grayscale-0"
              />
              <div className="absolute inset-0 bg-[rgba(15,16,17,0.55)] transition-colors duration-200 ease-out group-hover:bg-[rgba(15,16,17,0.3)]" />

              <div className="absolute inset-0 flex flex-col justify-between p-5 md:p-6">
                <div className="flex items-start justify-between gap-3">
                  <span className="num text-[15px] font-bold text-ink/80">
                    {String(i + 1).padStart(2, "0")}
                    <span className="text-ink/40">
                      {" "}
                      / {String(artists.length).padStart(2, "0")}
                    </span>
                  </span>
                  <span className="tag">{a.blurb}</span>
                </div>

                <div>
                  <p className="label text-ink/80">Artist</p>
                  <h3 className="mt-2 break-words font-[family-name:var(--font-hero)] text-[52px] uppercase leading-[1.02] md:text-[60px]">
                    {a.name}
                  </h3>
                  <div className="mt-4 flex items-center justify-between gap-3">
                    <span className="text-[14px] text-ink/85">
                      Urcă filmarea ta
                    </span>
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-ink text-on-accent transition-colors duration-200 ease-out group-hover:bg-accent">
                      <ArrowUpRight aria-hidden size={22} strokeWidth={2.25} />
                    </span>
                  </div>
                </div>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Back to the artist cards, forgetting the current choice. */
export function ChangeArtist({ campaignId }: { campaignId: string }) {
  return (
    <Link
      href={`/c/${campaignId}`}
      onClick={() => remember(campaignId, null)}
      className="label inline-flex h-11 items-center hover:text-ink"
    >
      Alt artist
    </Link>
  );
}
