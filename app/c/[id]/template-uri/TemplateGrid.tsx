"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { readDraft, writeDraft } from "@/lib/draft";
import { LOOKS, type LookId } from "@/lib/looks";
import { PHOTOS } from "@/lib/photos";

const PREVIEWS = [
  PHOTOS.phones.url,
  PHOTOS.stageTall.url,
  PHOTOS.stageWide.url,
  PHOTOS.phones.url,
];

export function TemplateGrid({ campaignId }: { campaignId: string }) {
  const router = useRouter();
  const [look, setLook] = useState<LookId | null>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLook(readDraft(campaignId).look);
  }, [campaignId]);

  function choose(id: LookId) {
    writeDraft(campaignId, { look: id });
    router.push(`/c/${campaignId}`);
  }

  return (
    <ul className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-5 lg:gap-5">
      {LOOKS.map((l, i) => {
        const active = look === l.id;
        return (
          <li
            key={l.id}
            className="animate-in"
            style={{ animationDelay: `${i * 60}ms` }}
          >
            <button
              type="button"
              onClick={() => choose(l.id)}
              aria-pressed={active}
              className={`group block w-full overflow-hidden rounded-[24px] border-2 text-left transition-[border-color,transform] duration-200 ease-out hover:scale-[1.02] ${
                active
                  ? "border-accent"
                  : "border-transparent hover:border-line"
              }`}
            >
              <span className="relative block aspect-[9/16] overflow-hidden bg-surface2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={PREVIEWS[i % PREVIEWS.length]}
                  alt=""
                  className="cc-drift h-full w-full object-cover"
                  style={{ filter: l.css }}
                />
                {l.id === "cinematic" && (
                  <>
                    <span className="absolute inset-x-0 top-0 h-[8%] bg-black" />
                    <span className="absolute inset-x-0 bottom-0 h-[8%] bg-black" />
                  </>
                )}
                {l.id === "fire" ? (
                  <span className="absolute inset-x-0 top-1/2 -translate-y-1/2 text-center text-[13px] text-[#FFF61B]">
                    acasă.
                  </span>
                ) : (
                  <span className="absolute inset-x-0 top-1/2 -translate-y-1/2 text-center font-display text-[22px] font-bold uppercase leading-tight md:text-[26px]">
                    seara <span className="text-accent">asta</span>
                  </span>
                )}
                {active ? (
                  <span className="chip absolute left-3 top-3">Ales</span>
                ) : l.tag ? (
                  <span className="tag absolute left-3 top-3">{l.tag}</span>
                ) : null}
              </span>
              <span className="block bg-surface px-4 py-3.5">
                <span className="block font-display text-[19px] font-bold tracking-tight">
                  {l.name}
                </span>
                <span className="mt-0.5 block text-[13px] text-muted">
                  {l.blurb}
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
