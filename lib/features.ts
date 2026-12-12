/**
 * Personal ticket links (/r/[code] -> Stripe test checkout -> sale attributed to
 * the fan) are built but switched off for now: fans earn coins and spend them in
 * the shop instead. Set NEXT_PUBLIC_TICKET_LINKS=1 (and TICKET_LINKS=1 for the
 * worker) to bring them back.
 */
export const TICKET_LINKS = process.env.NEXT_PUBLIC_TICKET_LINKS === "1";
