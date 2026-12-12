import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/** False until the Supabase keys are in .env.local: routes fall back to static data. */
export const hasSupabase = Boolean(url && anon);

let browserClient: SupabaseClient | null = null;

/** Read-only client (anon key, RLS). Safe in the browser. */
export function supabaseAnon(): SupabaseClient {
  if (!url || !anon) throw new Error("Supabase is not configured");
  if (!browserClient) {
    browserClient = createClient(url, anon, {
      auth: { persistSession: false },
    });
  }
  return browserClient;
}

/** Service-role client. Server only: route handlers and scripts. */
export function supabaseAdmin(): SupabaseClient {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key)
    throw new Error("SUPABASE_SERVICE_ROLE_KEY is not configured");
  return createClient(url, key, { auth: { persistSession: false } });
}

export const hasSupabaseAdmin = Boolean(
  url && process.env.SUPABASE_SERVICE_ROLE_KEY,
);
