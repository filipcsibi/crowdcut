import Link from "next/link";
import { listOrgEvents, orgAuthorized } from "@/lib/org";
import { hasSupabaseAdmin } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export default async function OrgHome({ searchParams }: PageProps<"/org">) {
  const { stare } = await searchParams;
  const authorized = await orgAuthorized();

  return (
    <main className="page pb-24 pt-10 md:pt-16">
      <p className="label">Organizatori</p>
      <h1 className="h-display mt-4">Panoul tău</h1>
      <p className="mt-5 max-w-[56ch] text-[17px] text-muted">
        Vezi ce a filmat publicul, care au fost momentele cele mai filmate, cine
        îți vinde bilete și ce filmări pot apărea în aftermovie-urile altor
        fani.
      </p>

      <div className="mt-10 grid gap-4 md:grid-cols-2 lg:gap-6">
        <Link
          href="/org/demo"
          className="card block p-6 transition-colors duration-200 ease-out hover:border-muted"
        >
          <span className="pill-alert">Date demo</span>
          <h2 className="mt-4 text-[22px] font-bold tracking-[-0.02em]">
            Eveniment demo
          </h2>
          <p className="mt-1.5 text-muted">
            Un exemplu cu cifre inventate, ca să vezi cum arată panoul.
          </p>
        </Link>

        {!hasSupabaseAdmin ? (
          <div className="card p-6">
            <h2 className="text-[22px] font-bold tracking-[-0.02em]">
              Evenimentele tale
            </h2>
            <p className="mt-1.5 text-muted">
              Apar aici după ce conectăm baza de date.
            </p>
          </div>
        ) : !authorized ? (
          <form action="/api/org/login" method="post" className="card p-6">
            <h2 className="text-[22px] font-bold tracking-[-0.02em]">
              Evenimentele tale
            </h2>
            <label htmlFor="org-key" className="label mt-5 block">
              Cheia de organizator
            </label>
            <input
              id="org-key"
              name="key"
              type="password"
              autoComplete="off"
              required
              className="mt-3 h-12 w-full rounded-[12px] border border-line bg-surface2 px-4 text-[16px] outline-none focus:border-muted"
            />
            {stare === "gresit" && (
              <p className="mt-3 text-[13px] text-alert">Cheia nu e corectă.</p>
            )}
            <button type="submit" className="btn-primary mt-5 h-12">
              Intră
            </button>
          </form>
        ) : (
          (await listOrgEvents()).map((e) => (
            <Link
              key={e.id}
              href={`/org/${e.id}`}
              className="card block p-6 transition-colors duration-200 ease-out hover:border-muted"
            >
              <span className={e.status === "ready" ? "chip" : "tag"}>
                {e.status === "ready"
                  ? "Gata de filmări"
                  : e.status === "processing"
                    ? "Se procesează"
                    : "Fără înregistrare oficială"}
              </span>
              <h2 className="mt-4 text-[22px] font-bold tracking-[-0.02em]">
                {e.title}
              </h2>
              <p className="mt-1.5 text-muted">
                {[e.venue, e.happened_on].filter(Boolean).join(" · ")}
              </p>
            </Link>
          ))
        )}
      </div>
    </main>
  );
}
