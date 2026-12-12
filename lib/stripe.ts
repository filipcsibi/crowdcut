import Stripe from "stripe";

const key = process.env.STRIPE_SECRET_KEY;

/** Only test-mode keys are accepted: this build must never take real money. */
export const hasStripe = Boolean(key && key.startsWith("sk_test_"));

export function stripe() {
  if (!key || !key.startsWith("sk_test_"))
    throw new Error("STRIPE_SECRET_KEY must be a test-mode key (sk_test_...)");
  return new Stripe(key);
}

export function formatRon(bani: number) {
  return `${(bani / 100).toLocaleString("ro-RO", { maximumFractionDigits: 2 })} lei`;
}
