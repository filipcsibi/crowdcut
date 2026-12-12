"use client";

import { useState } from "react";
import type { OrgFootage } from "@/lib/org";

export function FootageCard({
  footage,
  readOnly,
  when,
}: {
  footage: OrgFootage;
  readOnly: boolean;
  when: string | null;
}) {
  const [approved, setApproved] = useState(footage.approved);
  const [busy, setBusy] = useState(false);
  // Without the fan's consent the organiser cannot approve it, only see it.
  const canApprove = footage.shared_consent && footage.status === "synced";

  async function toggle() {
    if (readOnly || busy || (!approved && !canApprove)) return;
    setBusy(true);
    const next = !approved;
    const res = await fetch(`/api/org/footage/${footage.id}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ approved: next }),
    }).catch(() => null);
    if (res?.ok) setApproved(next);
    setBusy(false);
  }

  const state = !footage.shared_consent
    ? "Fără acord de partajare"
    : footage.status !== "synced"
      ? "Negăsită în show"
      : approved
        ? "Aprobată"
        : "Scoasă";

  return (
    <div className="card overflow-hidden">
      <div className="relative aspect-[9/16] bg-surface2">
        {footage.thumb_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={footage.thumb_url}
            alt=""
            loading="lazy"
            className="absolute inset-0 h-full w-full object-cover"
          />
        )}
        {when && <span className="tag absolute left-2 top-2 num">{when}</span>}
        <span className="tag absolute bottom-2 left-2">
          {Math.round(footage.quality * 100)}
        </span>
      </div>
      <div className="p-3">
        <p className="truncate text-[13px] font-medium">
          {footage.handle ? `@${footage.handle}` : "Anonim"}
        </p>
        <button
          type="button"
          onClick={toggle}
          disabled={readOnly || busy || (!approved && !canApprove)}
          aria-pressed={approved}
          className={`mt-2 flex min-h-[36px] w-full items-center justify-center rounded-full border px-3 text-[12px] font-semibold transition-colors duration-200 ease-out disabled:cursor-default ${
            approved ? "border-ink text-ink" : "border-line text-muted"
          }`}
        >
          {state}
        </button>
      </div>
    </div>
  );
}
