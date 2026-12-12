import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { TICKET_LINKS } from "@/lib/features";
import { HEAT_STEP, getOrgEvent, orgAuthorized } from "@/lib/org";
import { formatRon } from "@/lib/stripe";
import { FootageCard } from "./FootageCard";

export const dynamic = "force-dynamic";

const clock = (s: number) =>
  `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export default async function OrgEventPage({
  params,
}: PageProps<"/org/[eventId]">) {
  const { eventId } = await params;
  if (eventId !== "demo" && !(await orgAuthorized())) redirect("/org");
  const event = await getOrgEvent(eventId);
  if (!event) notFound();

  const { stats } = event;
  const maxHeat = Math.max(1, ...event.heat);
  const peakSteps = new Set(
    event.peaks.map((p) => Math.round(p.at / HEAT_STEP)),
  );
  const fan = event.footage.filter((f) => f.source === "fan");
  const groups = [
    ...event.segments.map((s) => ({
      label: s.label,
      items: fan.filter(
        (f) => f.t_start !== null && f.t_start >= s.start && f.t_start < s.end,
      ),
    })),
    {
      label: event.segments.length
        ? "În afara setlist-ului"
        : "Pe cronologia show-ului",
      items: fan.filter(
        (f) =>
          f.t_start !== null &&
          !event.segments.some(
            (s) => f.t_start! >= s.start && f.t_start! < s.end,
          ),
      ),
    },
    { label: "Negăsite în show", items: fan.filter((f) => f.t_start === null) },
  ].filter((g) => g.items.length > 0);

  return (
    <main className="page pb-24 pt-6 md:pt-12">
      <Link href="/org" className="label inline-flex h-11 items-center">
        Toate evenimentele
      </Link>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        {event.demo && <span className="pill-alert">Date demo, inventate</span>}
        <span className={event.status === "ready" ? "chip" : "tag"}>
          {event.status === "ready"
            ? "Gata de filmări"
            : "Fără înregistrare oficială"}
        </span>
        {event.bpm ? <span className="tag">{event.bpm} BPM</span> : null}
        <span className="tag">{clock(event.duration)} durată</span>
      </div>
      <h1 className="h-display mt-4">{event.title}</h1>

      {event.status !== "ready" && !event.demo && (
        <div className="card mt-8 p-6">
          <p className="label">Primul pas</p>
          <p className="mt-3 text-muted">
            Urcă înregistrarea oficială. Ea definește cronologia show-ului.
          </p>
          <pre className="mt-4 overflow-x-auto rounded-[12px] bg-surface2 p-4 text-[13px]">
            npm run event -- {event.id} /cale/catre/oficial.mp4 --master
          </pre>
        </div>
      )}

      <section className="mt-10 grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        {[
          {
            label: "Fani care au urcat",
            value: stats.fans.toLocaleString("ro-RO"),
          },
          {
            label: "Filmări găsite în show",
            value: `${stats.synced} din ${stats.files}`,
          },
          {
            label: "Aftermovie-uri",
            value: stats.aftermovies.toLocaleString("ro-RO"),
          },
          TICKET_LINKS
            ? {
                label: "Bilete vândute",
                value: stats.tickets.toLocaleString("ro-RO"),
                accent: true,
              }
            : {
                label: "Filmări aprobate",
                value: event.footage
                  .filter((f) => f.source === "fan" && f.approved)
                  .length.toLocaleString("ro-RO"),
                accent: true,
              },
        ].map((s) => (
          <div key={s.label} className="card p-5">
            <p className="label">{s.label}</p>
            <p
              className={`num mt-3 text-[32px] font-bold leading-none ${s.accent ? "text-accent" : ""}`}
            >
              {s.value}
            </p>
          </div>
        ))}
      </section>
      <p className="mt-3 text-[13px] text-muted">
        {stats.officialCameras}{" "}
        {stats.officialCameras === 1 ? "cameră oficială" : "camere oficiale"}{" "}
        {TICKET_LINKS && (
          <>
            {" "}
            · încasări prin linkurile fanilor: {formatRon(stats.revenueBani)}
            {event.demo ? "" : " (Stripe, mod test)"}
          </>
        )}
      </p>

      {/* Crowd heatmap */}
      <section className="card mt-10 p-5 md:p-7">
        <h2 className="text-[22px] font-bold tracking-[-0.02em]">
          Harta momentelor
        </h2>
        <p className="mt-1.5 max-w-[64ch] text-muted">
          Câți fani filmau în fiecare moment al show-ului. Vârfurile sunt
          momentele care au contat pentru public.
        </p>
        <div
          role="img"
          aria-label={`Numărul de fani care filmau, pe toată durata show-ului. Maximum ${maxHeat} fani simultan.`}
          className="mt-6 flex h-40 items-end gap-px"
        >
          {event.heat.map((v, i) => (
            <div
              key={i}
              className="relative h-full flex-1"
              title={`${clock(i * HEAT_STEP)} · ${v} fani`}
            >
              <div
                className="absolute inset-x-0 bottom-0 rounded-t-[2px] bg-surface2"
                style={{
                  height: `${Math.round((event.energy[i] ?? 0) * 100)}%`,
                }}
              />
              <div
                className={`absolute inset-x-0 bottom-0 rounded-t-[2px] ${peakSteps.has(i) ? "bg-accent" : "bg-ink"}`}
                style={{ height: `${Math.round((v / maxHeat) * 100)}%` }}
              />
            </div>
          ))}
        </div>
        {event.segments.length > 0 && (
          <div className="mt-2 flex gap-px">
            {event.segments.map((s) => (
              <div
                key={s.id}
                className="truncate border-t border-line pt-2 text-[11px] text-muted"
                style={{
                  width: `${((s.end - s.start) / event.duration) * 100}%`,
                }}
                title={s.label}
              >
                {s.label}
              </div>
            ))}
          </div>
        )}
        <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-[12px] text-muted">
          <span className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-[2px] bg-ink" /> fani care
            filmau
          </span>
          <span className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-[2px] bg-accent" /> cele mai
            filmate momente
          </span>
          <span className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-[2px] bg-surface2" /> volumul
            muzicii
          </span>
        </div>

        {event.peaks.length > 0 && (
          <ol className="mt-6 grid gap-2 md:grid-cols-2">
            {event.peaks.map((p, i) => (
              <li
                key={p.at}
                className="flex items-center justify-between gap-4 rounded-[12px] bg-surface2 px-4 py-3"
              >
                <span className="flex min-w-0 items-center gap-3">
                  <span className="num w-5 text-muted">{i + 1}</span>
                  <span className="num font-bold">{clock(p.at)}</span>
                  <span className="truncate text-muted">
                    {p.label ?? "Fără etichetă în setlist"}
                  </span>
                </span>
                <span className="shrink-0 text-[13px]">{p.fans} fani</span>
              </li>
            ))}
          </ol>
        )}
      </section>

      {/* Sellers: only with personal ticket links on */}
      {TICKET_LINKS && (
        <section className="mt-10">
          <h2 className="text-[22px] font-bold tracking-[-0.02em]">
            Cine îți vinde bilete
          </h2>
          {event.sellers.length === 0 ? (
            <p className="mt-3 text-muted">
              Încă nicio vânzare prin linkurile fanilor.
            </p>
          ) : (
            <div className="card mt-4 overflow-hidden">
              <table className="w-full text-left text-[14px]">
                <thead>
                  <tr className="border-b border-line">
                    <th className="label px-5 py-4">Fan</th>
                    <th className="label px-5 py-4 text-right">Bilete</th>
                    <th className="label px-5 py-4 text-right">Încasări</th>
                  </tr>
                </thead>
                <tbody>
                  {event.sellers.map((s) => (
                    <tr
                      key={s.code}
                      className="border-b border-line last:border-0"
                    >
                      <td className="px-5 py-3 font-medium">@{s.handle}</td>
                      <td className="num px-5 py-3 text-right font-bold">
                        {s.tickets}
                      </td>
                      <td className="num px-5 py-3 text-right text-muted">
                        {formatRon(s.revenueBani)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Library */}
      <section className="mt-10">
        <h2 className="text-[22px] font-bold tracking-[-0.02em]">
          Biblioteca publicului
        </h2>
        <p className="mt-1.5 max-w-[64ch] text-muted">
          Tot ce au urcat fanii, așezat pe cronologia show-ului. O filmare poate
          apărea în aftermovie-urile altor fani doar dacă fanul a fost de acord
          și tu o lași aprobată.
        </p>
        {groups.length === 0 && (
          <p className="mt-4 text-muted">Încă nicio filmare de la fani.</p>
        )}
        {groups.map((g) => (
          <div key={g.label} className="mt-8">
            <p className="label">
              {g.label} · {g.items.length}
            </p>
            <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {g.items.slice(0, 40).map((f) => (
                <li key={f.id}>
                  <FootageCard
                    footage={f}
                    readOnly={event.demo}
                    when={f.t_start !== null ? clock(f.t_start) : null}
                  />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>
    </main>
  );
}
