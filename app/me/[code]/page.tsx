import Link from "next/link";
import { notFound } from "next/navigation";
import { SimBadge } from "@/components/SimBadge";
import {
  getCreatorByCode,
  getCreatorClips,
  getFeatureCount,
  getTicketCount,
} from "@/lib/data";
import { TICKET_LINKS } from "@/lib/features";
import { LEVELS, clipViewPoints, nextLevel } from "@/lib/points";
import { simulatorEnabled } from "@/lib/simulator";
import { TEMPLATES } from "@/lib/static-data";
import { hasSupabase } from "@/lib/supabase";
import { SignOutButton } from "./SignOutButton";
import { SimulateButton } from "./SimulateButton";

export const dynamic = "force-dynamic";

export default async function ProfilePage({ params }: PageProps<"/me/[code]">) {
  const { code: raw } = await params;
  const code = raw.toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(code)) notFound();

  if (!hasSupabase) {
    return (
      <main className="page pb-24 pt-10 md:pt-20">
        <p className="label">Cod {code}</p>
        <h1 className="h-display mt-3">
          Profilul apare după ce conectăm baza de date.
        </h1>
        <p className="mt-4 text-muted">Momentan rulăm pe date statice.</p>
      </main>
    );
  }

  const creator = await getCreatorByCode(code);
  if (!creator) notFound();

  const [clips, tickets, features] = await Promise.all([
    getCreatorClips(creator.id),
    getTicketCount(creator.id),
    getFeatureCount(creator.id),
  ]);
  const ready = clips.filter((c) => c.status === "ready");
  const views = ready.reduce((sum, c) => sum + c.views, 0);
  const simulated = ready.some((c) => c.views_simulated);
  const next = nextLevel(creator.points, tickets);
  const reward = LEVELS.find((l) => l.level === creator.level)?.reward;

  return (
    <main className="page pb-24 pt-10 md:pt-16">
      <div className="grid gap-10 md:grid-cols-[minmax(0,400px)_1fr] md:gap-16">
        <div>
          <p className="label">Nivel {creator.level}</p>
          <h1 className="h-display mt-3 break-all">@{creator.handle}</h1>

          <section className="mt-10 flex items-end justify-between">
            <div>
              <p className="label">Monede câștigate</p>
              <p className="num mt-2 text-[64px] font-semibold leading-none text-accent">
                {creator.points.toLocaleString("ro-RO")}
              </p>
            </div>
            {simulated && <SimBadge className="mb-2" />}
          </section>

          <section className="mt-8 grid grid-cols-2 gap-3">
            <Stat label="Clipuri" value={ready.length} />
            <Stat label="Views" value={views} simulated={simulated} />
            {TICKET_LINKS && <Stat label="Bilete" value={tickets} />}
            <Stat label="Apariții" value={features} />
          </section>

          <section className="card mt-4 p-5">
            <p className="label">
              {next ? `Până la ${next.level}` : "Nivel maxim"}
            </p>
            {next ? (
              <>
                <p className="mt-3 font-display text-[22px] font-semibold tracking-tight">
                  {next.reward}
                </p>
                <div className="mt-5 h-[2px] w-full overflow-hidden rounded-full bg-line">
                  <div
                    className="h-full bg-accent"
                    style={{ width: `${Math.round(next.progress * 100)}%` }}
                  />
                </div>
                <p className="mt-3 text-[13px] text-muted">
                  {[
                    next.pointsLeft > 0
                      ? `Încă ${next.pointsLeft.toLocaleString("ro-RO")} monede câștigate`
                      : null,
                    next.ticketsLeft > 0 ? "minimum un bilet vândut" : null,
                  ]
                    .filter(Boolean)
                    .join(" și ") || "Ai tot ce trebuie."}
                </p>
              </>
            ) : (
              <p className="mt-3 font-display text-[22px] font-semibold tracking-tight">
                {reward}
              </p>
            )}
            <p className="mt-4 text-[12px] text-muted">
              Nivelul ține de monedele câștigate în total, nu de sold.
            </p>
          </section>

          <section className="card mt-4 p-5">
            <p className="label">Shop</p>
            <p className="mt-3 text-muted">
              Schimbă monedele pe bilete, merch și experiențe.
            </p>
            <Link href="/shop" className="btn-ghost mt-4">
              Deschide shop-ul
            </Link>
          </section>

          {TICKET_LINKS && (
            <section className="card mt-4 p-5">
              <p className="label">Linkul tău de bilete</p>
              <p className="mt-3 select-all font-display text-[17px] tracking-tight">
                /r/{creator.code}
              </p>
              <Link href={`/r/${creator.code}`} className="btn-ghost mt-4">
                Deschide pagina de bilete
              </Link>
            </section>
          )}

          <SignOutButton code={creator.code} />

          {simulatorEnabled && <SimulateButton code={creator.code} />}
        </div>

        <div className="min-w-0">
          <p className="label">Clipurile tale</p>
          {clips.length === 0 ? (
            <p className="mt-4 text-muted">Niciun clip încă.</p>
          ) : (
            <ul className="mt-4 grid gap-3 lg:grid-cols-2">
              {clips.map((c) => (
                <li key={c.id}>
                  <Link
                    href={`/clip/${c.id}`}
                    className="card flex min-h-[72px] items-center justify-between px-5 py-4"
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-display text-[17px] font-semibold tracking-tight">
                        {c.hook_text ??
                          TEMPLATES.find((t) => t.id === c.template)?.name}
                      </span>
                      <span className="mt-1 block text-[13px] text-muted">
                        {c.status === "ready"
                          ? `${c.views.toLocaleString("ro-RO")} views · ${clipViewPoints(c.views)} monede`
                          : c.status === "failed"
                            ? "Montaj eșuat"
                            : "Se montează"}
                      </span>
                    </span>
                    {c.views_simulated && (
                      <SimBadge className="ml-3 shrink-0" />
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          )}

          <Link href="/" className="btn-primary mt-10 md:max-w-[320px]">
            Fă încă un clip
          </Link>
        </div>
      </div>
    </main>
  );
}

function Stat({
  label,
  value,
  simulated,
}: {
  label: string;
  value: number;
  simulated?: boolean;
}) {
  return (
    <div className="card p-4">
      <p className="label">{label}</p>
      <p className="num mt-3 text-[26px] font-semibold leading-none">
        {value.toLocaleString("ro-RO")}
      </p>
      {simulated && <SimBadge className="mt-3" />}
    </div>
  );
}
