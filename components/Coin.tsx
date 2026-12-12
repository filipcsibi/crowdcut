/** The CrowdCut coin: gold, with the play mark stamped on it. */
export function Coin({
  size = 24,
  className = "",
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      className={className}
      aria-hidden
    >
      <circle cx="24" cy="26" r="21" fill="#B87400" />
      <circle cx="24" cy="23" r="21" fill="#FFC53D" />
      <circle
        cx="24"
        cy="23"
        r="15.5"
        fill="none"
        stroke="#E09B00"
        strokeWidth="2.5"
      />
      <path d="M19.5 15.5v15L32 23z" fill="#B87400" />
      <path
        d="M9.5 17.5a15.5 15.5 0 0 1 9-8.5"
        fill="none"
        stroke="#FFF3C4"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  );
}
