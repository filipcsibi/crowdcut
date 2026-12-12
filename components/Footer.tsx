"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "./Logo";

export function Footer() {
  const pathname = usePathname();
  if (pathname.startsWith("/board") || pathname.startsWith("/r/")) return null;

  return (
    <footer className="mt-auto border-t border-line">
      <div className="page flex flex-col gap-8 py-12 md:flex-row md:items-start md:justify-between">
        <div className="max-w-[36ch]">
          <Logo />
          <p className="mt-4 text-[14px] text-muted">
            Filmările publicului de la show, sincronizate după sunet și montate
            în aftermovie-uri care promovează următorul eveniment.
          </p>
        </div>
        <nav aria-label="Subsol" className="flex gap-16 text-[14px]">
          <div className="flex flex-col gap-3">
            <span className="label">Produs</span>
            <Link href="/org" className="text-muted hover:text-ink">
              Organizatori
            </Link>
            <Link href="/shop" className="text-muted hover:text-ink">
              Shop
            </Link>
            <Link href="/campanii" className="text-muted hover:text-ink">
              Campanii
            </Link>
            <Link href="/board" className="text-muted hover:text-ink">
              Clasament
            </Link>
          </div>
          <div className="flex flex-col gap-3">
            <span className="label">Ajutor</span>
            <Link href="/#intrebari" className="text-muted hover:text-ink">
              Întrebări
            </Link>
            <Link href="/#cum-merge" className="text-muted hover:text-ink">
              Cum merge
            </Link>
          </div>
        </nav>
      </div>
      <div className="page border-t border-line py-6 text-[13px] text-faint">
        Proiect de hackathon. Clipurile sunt montaje din material real, fără
        fețe sau voci generate. Fotografii de stoc: PattayaPatrol și Tadeáš
        Bednarz, CC BY-SA 4.0, prin Wikimedia Commons.
      </div>
    </footer>
  );
}
