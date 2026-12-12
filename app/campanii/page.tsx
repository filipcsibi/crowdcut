import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { getCampaigns } from "@/lib/data";

export const dynamic = "force-dynamic";

const TICKER = [
  "Urci filmarea",
  "Primești aftermovie",
  "Strângi monede",
  "Iei premii",
];
// Each card leans a little and straightens when you point at it.
const TILT = [
  "md:-rotate-[1.5deg]",
  "md:rotate-[1deg]",
  "md:-rotate-[0.75deg]",
];

export default async function CampaignsPage() {
  const campaigns = await getCampaigns();
  const today = new Date().toISOString().slice(0, 10);

  return (
    <main className="pb-24 pt-6 md:pt-8">
      <div className="page flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <h1 className="h-display md:text-[44px]">La ce show ai fost?</h1>
        <ul className="flex flex-wrap gap-2 pb-1 md:pb-2">
          <li className="chip">+50 monede primul aftermovie</li>
          <li className="tag">+25 când apari în clipul altcuiva</li>
          <li className="tag">+20 fiecare următor</li>
        </ul>
      </div>

      <ul className="page mt-6 grid gap-5 sm:grid-cols-2 md:mt-8 lg:grid-cols-3 lg:gap-7">
        {campaigns.map((c, i) => {
          const isToday = c.event.happened_on === today;
          const date = c.event.happened_on
            ? new Date(c.event.happened_on).toLocaleDateString("ro-RO", {
                day: "numeric",
                month: "short",
                year: "numeric",
              })
            : null;
          return (
            <li
              key={c.id}
              className="animate-in"
              style={{ animationDelay: `${i * 70}ms` }}
            >
              <Link
                href={`/c/${c.id}`}
                className={`group relative block aspect-[3/4] overflow-hidden rounded-[28px] border border-line bg-surface transition-transform duration-200 ease-out hover:rotate-0 hover:scale-[1.02] hover:border-ink ${TILT[i % TILT.length]}`}
              >
                {c.cover_url && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={c.cover_url}
                    alt=""
                    className="absolute inset-0 h-full w-full object-cover transition-transform duration-200 ease-out group-hover:scale-105"
                  />
                )}
                <div className="absolute inset-0 bg-[rgba(15,16,17,0.5)] transition-colors duration-200 ease-out group-hover:bg-[rgba(15,16,17,0.3)]" />

                <div className="absolute inset-0 flex flex-col justify-between p-5 md:p-6">
                  <div className="flex items-start justify-between gap-3">
                    {c.reward_copy ? (
                      <span className="chip">{c.reward_copy}</span>
                    ) : (
                      <span />
                    )}
                    {isToday ? (
                      <span className="pill-alert gap-2">
                        <span
                          className="h-1.5 w-1.5 rounded-full bg-alert"
                          style={{
                            animation: "cc-pulse 1.2s ease-in-out infinite",
                          }}
                        />
                        Azi
                      </span>
                    ) : (
                      date && <span className="tag">{date}</span>
                    )}
                  </div>

                  <div>
                    {c.subtitle && (
                      <p className="label text-ink/80">{c.subtitle}</p>
                    )}
                    <h2 className="mt-2 font-[family-name:var(--font-hero)] text-[40px] uppercase leading-[1.05] md:text-[46px]">
                      {c.title}
                    </h2>
                    <div className="mt-4 flex items-center justify-between gap-3">
                      <span className="text-[14px] text-ink/85">
                        {[
                          c.event.venue,
                          c.event.title !== c.title ? c.event.title : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-ink text-on-accent transition-colors duration-200 ease-out group-hover:bg-accent">
                        <ArrowUpRight
                          aria-hidden
                          size={22}
                          strokeWidth={2.25}
                        />
                      </span>
                    </div>
                  </div>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>

      {/* Ticker: the whole deal in four beats */}
      <div
        className="mt-14 overflow-hidden border-y border-line py-4"
        aria-hidden
      >
        <div
          className="flex w-max"
          style={{ animation: "cc-marquee 26s linear infinite" }}
        >
          {[0, 1].map((copy) => (
            <div key={copy} className="flex shrink-0">
              {[...TICKER, ...TICKER].map((t, i) => (
                <span
                  key={i}
                  className="flex items-center font-[family-name:var(--font-hero)] text-[28px] uppercase md:text-[36px]"
                >
                  <span className={i % 4 === 3 ? "text-accent" : ""}>{t}</span>
                  <span className="mx-6 h-2 w-2 rounded-full bg-muted" />
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>
      <p className="sr-only">
        Urci filmarea, primești aftermovie, strângi monede, iei premii.
      </p>

      <div className="page mt-10 flex flex-wrap items-center justify-between gap-4">
        <p className="max-w-[60ch] text-muted">
          Alegi show-ul, urci ce ai filmat acolo și primești aftermovie-ul tău.
          Mai strângi o monedă la fiecare 100 de views.
        </p>
        <Link href="/shop" className="btn-ghost">
          Vezi ce poți lua din shop
        </Link>
      </div>
    </main>
  );
}
