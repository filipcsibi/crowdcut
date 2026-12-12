/** Shown next to every number that comes from the view simulator. */
export function SimBadge({ className = "" }: { className?: string }) {
  return <span className={`pill-alert ${className}`}>Simulare</span>;
}
