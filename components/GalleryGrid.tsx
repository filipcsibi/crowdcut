"use client";

import { Check, Lock, Search } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { accountsAvailable } from "@/lib/auth-client";
import { readCreator, subscribeCreator } from "@/lib/creator-store";
import { PHOTOS } from "@/lib/photos";
import { MAX_PICKS, readDraft, writeDraft } from "@/lib/draft";
import type { GalleryItem } from "@/lib/gallery";

const clock = (s: number) =>
  `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/**
 * The big gallery. With `selectFor` it becomes a picker: tapped clips are kept
 * in the draft of that campaign and used in the fan's next aftermovie.
 */
export function GalleryGrid({
  items,
  selectFor,
}: {
  items: GalleryItem[];
  selectFor?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  // Without a database (static demo) there are no accounts to sign in to.
  const signedIn = useSyncExternalStore(
    subscribeCreator,
    () => !accountsAvailable || readCreator() !== null,
    () => true,
  );
  const [picks, setPicks] = useState<string[]>([]);
  const [event, setEvent] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (selectFor) setPicks(readDraft(selectFor).picks);
  }, [selectFor]);

  const events = useMemo(() => {
    const seen = new Map<string, string>();
    for (const i of items) seen.set(i.event_id, i.event_title);
    return [...seen];
  }, [items]);
  // Search ignores case and diacritics: "smiley" finds "Smiley", "tzanca" style typing still works.
  const fold = (t: string) =>
    t
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
  const q = fold(query.trim());
  const shown = items.filter(
    (i) =>
      (!event || i.event_id === event) &&
      (!q ||
        fold(`${i.title ?? ""} ${i.handle ?? ""} ${i.event_title}`).includes(
          q,
        )),
  );

  function toggle(id: string) {
    if (!selectFor) return;
    const next = picks.includes(id)
      ? picks.filter((p) => p !== id)
      : picks.length < MAX_PICKS
        ? [...picks, id]
        : picks;
    setPicks(next);
    // Picking from the gallery implies the edit should use the gallery.
    const draft = readDraft(selectFor);
    writeDraft(selectFor, {
      picks: next,
      mode: next.length && draft.mode === "own" ? "mix" : draft.mode,
    });
  }

  // Signed out: a look at the gallery, and every tap leads to sign-in. When nobody has
  // shared anything yet, stock pictures stand in, labelled as examples.
  if (!signedIn) {
    const login = `/cont?next=${encodeURIComponent(pathname)}`;
    const stock = [
      PHOTOS.phones.url,
      PHOTOS.stageTall.url,
      PHOTOS.stageWide.url,
    ];
    const teaser =
      items.length > 0
        ? items
            .slice(0, 10)
            .map((i) => ({
              key: i.id,
              src: i.thumb_url,
              title: i.title,
              sub: i.handle ? `@${i.handle}` : "",
              sample: false,
            }))
        : Array.from({ length: 10 }, (_, k) => ({
            key: `sample-${k}`,
            src: stock[k % stock.length],
            title: null,
            sub: "",
            sample: true,
          }));
    return (
      <>
        <div className="card mt-6 flex flex-col items-start justify-between gap-4 p-5 md:flex-row md:items-center md:p-6">
          <div className="flex items-center gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] bg-surface2">
              <Lock aria-hidden size={20} strokeWidth={1.75} />
            </span>
            <div>
              <p className="font-display text-[19px] font-bold tracking-tight">
                {selectFor
                  ? "Intră în cont ca să alegi filmări"
                  : "Intră în cont ca să vezi toată galeria"}
              </p>
              <p className="mt-0.5 text-[14px] text-muted">
                Durează câteva secunde. Fără email de confirmare.
              </p>
            </div>
          </div>
          <div className="flex shrink-0 gap-2">
            <Link href={login} className="btn-primary h-12 w-auto">
              Intră în cont
            </Link>
            <Link href={`${login}&mod=nou`} className="btn-ghost">
              Cont nou
            </Link>
          </div>
        </div>
        <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 lg:gap-4">
          {teaser.map((t, i) => (
            <li
              key={t.key}
              className="animate-in"
              style={{ animationDelay: `${i * 30}ms` }}
            >
              <Link
                href={login}
                aria-label="Intră în cont ca să deschizi filmarea"
                className="group relative block aspect-[9/16] overflow-hidden rounded-[18px] border-2 border-transparent bg-surface2 transition-[border-color,transform] duration-200 ease-out hover:scale-[1.02] hover:border-ink"
              >
                {t.src && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={t.src}
                    alt=""
                    loading="lazy"
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                )}
                <div className="absolute inset-0 bg-[rgba(15,16,17,0.45)]" />
                <span className="absolute left-1/2 top-1/2 flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-[rgba(15,16,17,0.75)] transition-colors duration-200 ease-out group-hover:bg-accent group-hover:text-on-accent">
                  <Lock aria-hidden size={18} strokeWidth={2} />
                </span>
                {t.sample && (
                  <span className="tag absolute left-2 top-2 text-[10px]">
                    Exemplu
                  </span>
                )}
                {(t.title || t.sub) && (
                  <span className="absolute inset-x-2.5 bottom-2.5">
                    {t.title && (
                      <span className="block truncate text-[14px] font-bold">
                        {t.title}
                      </span>
                    )}
                    <span className="block truncate text-[12px] text-ink/85">
                      {t.sub}
                    </span>
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      </>
    );
  }

  if (items.length === 0) {
    return (
      <div className="card mt-8 p-8 text-center md:p-12">
        <p className="font-display text-[22px] font-bold tracking-tight">
          Galeria e goală deocamdată.
        </p>
        <p className="mx-auto mt-2 max-w-[44ch] text-muted">
          Aici apar filmările pe care fanii aleg să le împartă. Fii primul: urcă
          o filmare și bifează partajarea.
        </p>
        <Link
          href={selectFor ? `/c/${selectFor}` : "/campanii"}
          className="btn-primary mx-auto mt-6 w-auto"
        >
          Urcă o filmare
        </Link>
      </div>
    );
  }

  return (
    <>
      <div className="relative mt-6">
        <Search
          aria-hidden
          size={18}
          className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted"
        />
        <label htmlFor="gallery-search" className="sr-only">
          Caută în galerie
        </label>
        <input
          id="gallery-search"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Caută după artist, titlu sau @nume"
          className="h-[52px] w-full rounded-full border border-line bg-surface py-3.5 pl-11 pr-5 text-[16px] outline-none placeholder:text-muted/60 focus:border-muted"
        />
      </div>

      {!selectFor && events.length > 1 && (
        <div className="mt-6 flex flex-wrap gap-2">
          {[[null, "Toate"] as const, ...events].map(([id, title]) => (
            <button
              key={id ?? "all"}
              type="button"
              onClick={() => setEvent(id)}
              className={`h-10 rounded-full border px-4 text-[13px] font-semibold transition-colors duration-200 ease-out ${
                event === id
                  ? "border-ink bg-ink text-on-accent"
                  : "border-line text-muted hover:text-ink"
              }`}
            >
              {title}
            </button>
          ))}
        </div>
      )}

      <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 lg:gap-4">
        {shown.map((item, i) => {
          const on = picks.includes(item.id);
          const Card = selectFor ? "button" : "div";
          return (
            <li
              key={item.id}
              className="animate-in"
              style={{ animationDelay: `${Math.min(i, 12) * 30}ms` }}
            >
              <Card
                {...(selectFor
                  ? {
                      type: "button" as const,
                      onClick: () => toggle(item.id),
                      "aria-pressed": on,
                    }
                  : {})}
                className={`group relative block aspect-[9/16] w-full overflow-hidden rounded-[18px] border-2 bg-surface2 text-left transition-[border-color,transform] duration-200 ease-out ${
                  on ? "border-accent" : "border-transparent"
                } ${selectFor ? "hover:scale-[1.02]" : ""}`}
              >
                {item.thumb_url && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={item.thumb_url}
                    alt=""
                    loading="lazy"
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                )}
                <div className="absolute inset-x-0 bottom-0 h-1/3 bg-[rgba(15,16,17,0.6)]" />
                {selectFor && (
                  <span
                    className={`absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full border-2 transition-colors duration-200 ease-out ${
                      on
                        ? "border-accent bg-accent text-on-accent"
                        : "border-ink/70 bg-[rgba(15,16,17,0.5)]"
                    }`}
                  >
                    {on && <Check aria-hidden size={16} strokeWidth={3} />}
                  </span>
                )}
                <span className="absolute inset-x-2.5 bottom-2.5">
                  {item.title && (
                    <span className="block truncate text-[14px] font-bold">
                      {item.title}
                    </span>
                  )}
                  <span
                    className={`block truncate ${item.title ? "text-[12px] text-ink/85" : "text-[13px] font-bold"}`}
                  >
                    {item.handle ? `@${item.handle}` : "Anonim"}
                  </span>
                  <span className="block truncate text-[11px] text-ink/75">
                    {[
                      item.duration ? `${Math.round(item.duration)} s` : null,
                      item.t_start !== null
                        ? `la ${clock(item.t_start)} din show`
                        : null,
                      !selectFor ? item.event_title : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
              </Card>
            </li>
          );
        })}
      </ul>
      {shown.length === 0 && (
        <p className="mt-8 text-center text-muted">
          Nimic pentru „{query}”. Încearcă alt artist sau alt nume.
        </p>
      )}

      {selectFor && (
        <>
          <div className="cta-spacer" />
          <div className="cta-bar md:sticky md:bottom-6 md:mt-8 md:rounded-full md:border md:border-line md:bg-[rgba(15,16,17,0.9)] md:p-3 md:backdrop-blur-md">
            <div className="mx-auto flex max-w-[440px] items-center gap-3 md:max-w-none md:justify-between md:pl-4">
              <p className="hidden text-[14px] text-muted md:block">
                {picks.length
                  ? `${picks.length} din maximum ${MAX_PICKS} alese`
                  : "Atinge filmările pe care le vrei în clip"}
              </p>
              <button
                type="button"
                className="btn-primary md:w-auto"
                onClick={() => router.push(`/c/${selectFor}`)}
              >
                {picks.length
                  ? `Folosește ${picks.length} ${picks.length === 1 ? "filmare" : "filmări"}`
                  : "Înapoi fără să aleg"}
              </button>
            </div>
          </div>
        </>
      )}
    </>
  );
}
