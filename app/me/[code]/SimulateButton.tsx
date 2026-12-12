"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/** Dev-only. Rendered only when the simulator is enabled on the server. */
export function SimulateButton({ code }: { code: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function run() {
    setBusy(true);
    await fetch("/api/dev/simulate-views", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ code }),
    }).catch(() => {});
    router.refresh();
    setBusy(false);
  }

  return (
    <section className="mt-12 rounded-card border border-dashed border-line p-5">
      <p className="label">Dev · simulator</p>
      <p className="mt-3 text-[13px] text-muted">
        Views-urile nu sunt urmărite pe bune în acest build. Butonul adaugă
        views simulate și le marchează cu SIMULARE.
      </p>
      <button
        type="button"
        onClick={run}
        disabled={busy}
        className="btn-ghost mt-4"
      >
        {busy ? "Simulez..." : "Simulează views"}
      </button>
    </section>
  );
}
