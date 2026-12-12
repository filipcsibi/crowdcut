import {
  AudioWaveform,
  CalendarRange,
  Captions,
  Coins,
  Drum,
  Flame,
  Library,
  MapPin,
  Scissors,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Trophy,
  Upload,
  Video,
} from "lucide-react";
import Link from "next/link";
import { PHOTOS } from "@/lib/photos";
import { HeroDemo } from "./HeroDemo";

const STEPS = [
  {
    icon: MapPin,
    title: "Alegi show-ul la care ai fost",
    text: "Concert, festival sau club. Organizatorul a urcat deja înregistrarea oficială.",
  },
  {
    icon: Upload,
    title: "Urci ce ai filmat",
    text: "Până la cinci filmări de pe telefon, verticale sau orizontale, oricât de zgomotoase.",
  },
  {
    icon: Scissors,
    title: "AI-ul sincronizează și montează",
    text: "Îți găsește filmarea în show după sunet și o taie pe beat, alături de alte unghiuri.",
  },
  {
    icon: Coins,
    title: "Postezi și strângi monede",
    text: "Clipul vine cu hook și caption. Primești monede pe care le schimbi în shop pe bilete și merch.",
  },
];

const FEATURES = [
  {
    icon: AudioWaveform,
    title: "Sincronizare după sunet",
    text: "Aceeași secundă a show-ului, găsită în filmările tuturor. Merge și cu public care urlă peste muzică.",
  },
  {
    icon: Video,
    title: "Multicam din public",
    text: "Momentul tău din mai multe unghiuri: al tău, ale altor fani și camerele oficiale.",
  },
  {
    icon: Drum,
    title: "Tăieturi pe beat",
    text: "Montajul urmărește ritmul piesei și se îndesește când muzica urcă.",
  },
  {
    icon: Smartphone,
    title: "Vertical fără să taie nimic",
    text: "Cadrul original stă întreg în centru, pe un fundal blurat. Nicio față tăiată la margine.",
  },
  {
    icon: Captions,
    title: "Hook, caption și subtitrări",
    text: "Hook de maximum șapte cuvinte, caption cu #ad și versuri cuvânt cu cuvânt.",
  },
  {
    icon: Coins,
    title: "Monede și shop",
    text: "Monede pentru fiecare aftermovie, pentru views și de fiecare dată când filmarea ta apare în clipul altcuiva.",
  },
];

const ORGANISER = [
  {
    icon: ShoppingBag,
    title: "Shop cu premiile tale",
    text: "Tu alegi ce pot lua fanii cu monedele: bilete, merch, experiențe.",
  },
  {
    icon: Library,
    title: "Biblioteca publicului",
    text: "Tot ce a filmat lumea, așezat pe cronologia show-ului, pe artist și piesă.",
  },
  {
    icon: Flame,
    title: "Harta momentelor",
    text: "Secundele filmate de cei mai mulți oameni: știi ce a contat cu adevărat.",
  },
  {
    icon: CalendarRange,
    title: "Campanii tot anul",
    text: "„Acum un an erai aici” la anunțul de line-up, din aceleași filmări.",
  },
  {
    icon: ShieldCheck,
    title: "Tu aprobi ce intră",
    text: "Filmările fanilor apar în alte clipuri doar cu acordul lor și cu al tău.",
  },
  {
    icon: Trophy,
    title: "Clasament live",
    text: "Pentru ecranul mare: cei mai activi fani, în timp real.",
  },
];

const FAQ = [
  {
    q: "Cum îmi găsiți filmarea în show?",
    a: "După sunet. Comparăm amprenta audio a filmării tale cu înregistrarea oficială a show-ului și aflăm exact la ce secundă ai filmat. Nu contează când ai pornit filmarea și nici dacă telefonul avea ora greșită.",
  },
  {
    q: "Ce se întâmplă dacă nu găsiți filmarea mea?",
    a: "Se poate întâmpla când ai filmat între piese sau organizatorul nu a urcat încă înregistrarea. Primești oricum un clip, montat doar din filmarea ta, cu sunetul ei.",
  },
  {
    q: "N-am filmat nimic. Pot primi un clip?",
    a: "Da. Lași lista de filmări goală și primești un clip din filmările oficiale și ale fanilor care au fost de acord să le împartă.",
  },
  {
    q: "Cine îmi vede filmările?",
    a: "Fișierul original este șters imediat după procesare. Filmarea ta apare în clipurile altor fani doar dacă bifezi acordul, și ești creditat pe ecran. Fără acord, o folosim numai în aftermovie-ul tău.",
  },
  {
    q: "Cum câștig monede și ce fac cu ele?",
    a: "50 de monede pentru primul aftermovie și 20 pentru fiecare următor, 1 monedă la 100 de views și 25 de fiecare dată când filmarea ta apare în aftermovie-ul altcuiva. Le schimbi în shop pe bilete, merch și experiențe.",
  },
  {
    q: "Numărul de views este real?",
    a: "În această versiune views-urile nu sunt urmărite pe platforme. Orice cifră simulată este marcată vizibil cu eticheta SIMULARE. Clipurile sunt marcate cu #ad, pentru că primești recompense pentru ele.",
  },
];

export default function Home() {
  return (
    <main>
      {/* Hero: text and call to action on the left, the product on the right, all on the first screen */}
      <section className="page pb-14 pt-10 lg:flex lg:min-h-[calc(100svh-84px)] lg:items-center lg:py-8">
        <div className="grid w-full items-center gap-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-10 xl:gap-14">
          <div className="text-center lg:text-left">
            <h1 className="h-display mx-auto max-w-[14ch] lg:mx-0 lg:text-[48px] xl:text-[58px]">
              Filmarea ta de la show devine{" "}
              <span className="text-accent">aftermovie</span>
            </h1>
            <p className="mx-auto mt-5 max-w-[44ch] text-[16px] text-muted lg:mx-0">
              Urci ce ai filmat la concert. AI-ul o potrivește după sunet cu
              filmările celorlalți fani și cu cele oficiale și îți taie un clip
              din mai multe unghiuri, pe beat.
            </p>
            <div id="incepe" className="mt-7 scroll-mt-28">
              <Link
                href="/campanii"
                className="btn-primary mx-auto w-auto pl-7 pr-2 lg:mx-0 lg:w-fit"
              >
                Urcă filmarea ta
                <span className="flex h-10 items-center rounded-full bg-black/15 px-4 text-[12px]">
                  Gratuit
                </span>
              </Link>
              <p className="mt-4 text-[13px] text-faint">
                Alegi show-ul, urci filmările, primești clipul. Fără cont.
              </p>
            </div>
          </div>
          <HeroDemo />
        </div>
      </section>

      {/* Facts strip: only things that are true of this build */}
      <section className="border-y border-line">
        <ul className="page grid grid-cols-2 gap-y-6 py-8 text-center md:grid-cols-4">
          {[
            ["5", "filmări urcate odată"],
            ["9:16", "gata de TikTok, Reels, Shorts"],
            ["25", "monede când apari în clipul altcuiva"],
            ["0", "conturi sau parole"],
          ].map(([k, t]) => (
            <li key={t}>
              <p className="num text-[28px] font-bold leading-none">{k}</p>
              <p className="mt-2 text-[13px] text-muted">{t}</p>
            </li>
          ))}
        </ul>
      </section>

      {/* Steps */}
      <section id="cum-merge" className="page scroll-mt-24 py-20 md:py-28">
        <h2 className="h-section mx-auto max-w-[22ch] text-center">
          De la filmarea din telefon la aftermovie, în 4 pași.
        </h2>
        <p className="mx-auto mt-4 max-w-[44ch] text-center text-[17px] text-muted">
          Tu urci filmarea. CrowdCut face restul.
        </p>
        <div className="mt-14 grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-6">
          <figure className="relative min-h-[320px] overflow-hidden rounded-card border border-line">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={PHOTOS.phones.url}
              alt=""
              loading="lazy"
              className="absolute inset-0 h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-[rgba(15,16,17,0.55)]" />
            <figcaption className="absolute inset-x-0 bottom-0 p-6 md:p-8">
              <p className="label text-ink/80">Aici începe</p>
              <p className="mt-3 max-w-[18ch] font-display text-[28px] font-bold leading-[1.05] tracking-[-0.03em] md:text-[34px]">
                Toată lumea filmează. Aproape nimic nu ajunge nicăieri.
              </p>
            </figcaption>
          </figure>
          <ol className="grid gap-4 lg:gap-6">
            {STEPS.map((s, i) => (
              <li key={s.title} className="card flex items-start gap-5 p-6">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] bg-surface2">
                  <s.icon aria-hidden size={22} strokeWidth={1.75} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-4">
                    <span className="font-display text-[19px] font-bold leading-snug tracking-[-0.02em]">
                      {s.title}
                    </span>
                    <span className="num text-[13px] text-muted">0{i + 1}</span>
                  </span>
                  <span className="mt-1.5 block text-muted">{s.text}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Features */}
      <section id="ce-face" className="scroll-mt-24 border-y border-line">
        <div className="page py-20 md:py-28">
          <h2 className="h-section mx-auto max-w-[22ch] text-center">
            Mii de telefoane. Un singur montaj.
          </h2>
          <p className="mx-auto mt-4 max-w-[52ch] text-center text-[17px] text-muted">
            La fiecare show, publicul filmează totul. CrowdCut pune filmările
            cap la cap, ca ele să nu mai rămână în telefoane.
          </p>
          <ul className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
            {FEATURES.map((f, i) =>
              i === 1 ? (
                // The headline feature gets the photo: it is the thing nobody else does.
                <li
                  key={f.title}
                  className="relative min-h-[260px] overflow-hidden rounded-card border border-line sm:col-span-2 lg:col-span-1 lg:row-span-2"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={PHOTOS.stageTall.url}
                    alt=""
                    loading="lazy"
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                  <div className="absolute inset-0 bg-[rgba(15,16,17,0.55)]" />
                  <div className="absolute inset-0 flex flex-col justify-between p-6 md:p-7">
                    <span className="flex h-12 w-12 items-center justify-center rounded-[14px] bg-accent text-on-accent">
                      <f.icon aria-hidden size={22} strokeWidth={1.75} />
                    </span>
                    <div>
                      <h3 className="text-[26px] font-bold leading-[1.05] tracking-[-0.03em]">
                        {f.title}
                      </h3>
                      <p className="mt-2 text-ink/85">{f.text}</p>
                    </div>
                  </div>
                </li>
              ) : (
                <li key={f.title} className="card p-6 md:p-7">
                  <span className="flex h-12 w-12 items-center justify-center rounded-[14px] bg-surface2">
                    <f.icon aria-hidden size={22} strokeWidth={1.75} />
                  </span>
                  <h3 className="mt-5 text-[19px] font-bold leading-snug tracking-[-0.02em]">
                    {f.title}
                  </h3>
                  <p className="mt-2 text-muted">{f.text}</p>
                </li>
              ),
            )}
          </ul>
        </div>
      </section>

      {/* Organisers */}
      <section id="organizatori" className="page scroll-mt-24 py-20 md:py-28">
        <h2 className="h-section mx-auto max-w-[22ch] text-center">
          Ce primește organizatorul.
        </h2>
        <p className="mx-auto mt-4 max-w-[52ch] text-center text-[17px] text-muted">
          Festivaluri, case de discuri, promoteri, cluburi: fiecare aftermovie
          postat vinde următorul eveniment.
        </p>
        <div className="relative mt-14 overflow-hidden rounded-card border border-line">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={PHOTOS.stageWide.url}
            alt=""
            loading="lazy"
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-[rgba(15,16,17,0.7)]" />
          <div className="relative grid gap-8 p-6 md:grid-cols-[1fr_auto] md:items-end md:p-10">
            <div>
              <p className="label text-ink/80">Harta momentelor</p>
              <p className="mt-3 max-w-[22ch] font-display text-[28px] font-bold leading-[1.05] tracking-[-0.03em] md:text-[36px]">
                Vezi secunda în care tot publicul a scos telefonul.
              </p>
            </div>
            <div
              aria-hidden
              className="flex h-24 items-end gap-[3px] md:w-[360px]"
            >
              {[
                2, 3, 2, 4, 6, 9, 14, 11, 6, 4, 3, 5, 8, 16, 22, 17, 9, 5, 4, 6,
                7, 5, 3, 4, 10, 19, 24, 15, 8, 4,
              ].map((v, i) => (
                <span
                  key={i}
                  className={`flex-1 rounded-t-[2px] ${v >= 22 ? "bg-accent" : "bg-ink"}`}
                  style={{ height: `${(v / 24) * 100}%` }}
                />
              ))}
            </div>
          </div>
        </div>
        <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:mt-6 lg:grid-cols-3 lg:gap-6">
          {ORGANISER.map((a) => (
            <li key={a.title} className="card flex items-start gap-4 p-6">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] bg-surface2">
                <a.icon aria-hidden size={20} strokeWidth={1.75} />
              </span>
              <span>
                <h3 className="text-[18px] font-bold tracking-[-0.02em]">
                  {a.title}
                </h3>
                <p className="mt-1.5 text-muted">{a.text}</p>
              </span>
            </li>
          ))}
        </ul>
        <div className="mt-8 text-center">
          <Link href="/org" className="btn-ghost">
            Panoul organizatorului
          </Link>
        </div>
      </section>

      {/* Campaigns band */}
      <section className="page">
        <div className="flex flex-col items-start justify-between gap-6 rounded-[28px] border border-line bg-surface p-8 md:flex-row md:items-center md:p-12">
          <div>
            <p className="label">Campanii cu premii</p>
            <h2 className="mt-3 text-[28px] font-bold leading-tight tracking-[-0.03em] md:text-[36px]">
              Ai fost la un show? Caută-l aici.
            </h2>
            <p className="mt-2 max-w-[52ch] text-muted">
              Urci filmările, postezi aftermovie-ul și strângi monede pentru
              bilete, merch și experiențe.
            </p>
          </div>
          <Link href="/campanii" className="btn-primary w-auto shrink-0">
            Vezi campaniile
          </Link>
        </div>
      </section>

      {/* FAQ */}
      <section id="intrebari" className="page scroll-mt-24 py-20 md:py-28">
        <h2 className="h-section text-center">Ai întrebări?</h2>
        <div className="mx-auto mt-12 max-w-[760px] border-t border-line">
          {FAQ.map((f) => (
            <details key={f.q} className="group border-b border-line">
              <summary className="flex min-h-[68px] cursor-pointer list-none items-center justify-between gap-6 py-4 text-[17px] font-semibold [&::-webkit-details-marker]:hidden">
                {f.q}
                <span
                  aria-hidden
                  className="relative h-4 w-4 shrink-0 text-muted"
                >
                  <span className="absolute left-0 top-1/2 h-[2px] w-4 -translate-y-1/2 rounded-full bg-current" />
                  <span className="absolute left-1/2 top-0 h-4 w-[2px] -translate-x-1/2 rounded-full bg-current transition-transform duration-200 ease-out group-open:rotate-90" />
                </span>
              </summary>
              <p className="max-w-[64ch] pb-6 text-muted">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* Final CTA */}
      <section className="page pb-24">
        <div className="rounded-[28px] border border-line bg-surface px-6 py-16 text-center md:py-20">
          <h2 className="h-display mx-auto max-w-[16ch]">
            Filmarea ta merită mai mult decât un story.
          </h2>
          <Link href="/campanii" className="btn-primary mx-auto mt-8 w-auto">
            Urcă filmarea ta
          </Link>
        </div>
      </section>
    </main>
  );
}
