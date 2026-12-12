import { useId } from "react";

/** Mark: a play triangle cut by a slanted line. Wordmark: "Cut" in green. */
export function Logo() {
  const mask = useId();
  return (
    <span className="inline-flex items-center gap-2">
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 96 96"
        width="32"
        height="32"
        aria-hidden
      >
        <defs>
          <mask id={mask}>
            <rect width="96" height="96" fill="#fff" />
            <line
              x1="60"
              y1="2"
              x2="30"
              y2="94"
              stroke="#000"
              strokeWidth="9"
            />
          </mask>
        </defs>
        <path
          d="M20 12 L20 84 L82 48 Z"
          fill="#76F44F"
          stroke="#76F44F"
          strokeWidth="8"
          strokeLinejoin="round"
          mask={`url(#${mask})`}
        />
      </svg>
      <span className="font-display text-[22px] font-bold tracking-[-0.03em] text-ink">
        Crowd<span className="text-accent">Cut</span>
      </span>
    </span>
  );
}
