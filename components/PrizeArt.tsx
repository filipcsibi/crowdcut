/**
 * Prize pictures: cut-out PNGs in /public/prizes. They were generated with an
 * image model (no people in them) and cut out of their background, so they sit
 * on any card colour.
 */
type Kind = "shirt" | "mic" | "ticket" | "crown" | "sticker" | "cash";

export function PrizeArt({
  kind,
  size = 120,
  className = "",
}: {
  kind: Kind;
  size?: number;
  className?: string;
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/prizes/${kind}.png`}
      alt=""
      loading="lazy"
      width={size}
      height={size}
      className={`object-contain ${className}`}
      // A thin light rim: the black t-shirt and the lanyard would vanish on a dark card.
      style={{
        width: size,
        height: size,
        filter:
          "drop-shadow(0 0 1px rgba(255,255,255,0.45)) drop-shadow(0 10px 18px rgba(0,0,0,0.45))",
      }}
    />
  );
}
