import { type SupabaseClient, createClient } from "@supabase/supabase-js";
import { clearCreator, readCreator, writeCreator } from "./creator-store";

let client: SupabaseClient | null = null;

/** Browser client that keeps the session (the read-only one in lib/supabase.ts does not). */
function auth(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) throw new Error("Supabase is not configured");
  client ??= createClient(url, anon, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      storageKey: "cc_auth",
    },
  });
  return client;
}

export const accountsAvailable = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL &&
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
);

/** The current access token, or null when nobody is signed in. */
export async function accessToken(): Promise<string | null> {
  if (!accountsAvailable) return null;
  const { data } = await auth().auth.getSession();
  return data.session?.access_token ?? null;
}

/** Headers for a call to our own API on behalf of the signed-in fan. */
export async function authHeaders(): Promise<Record<string, string>> {
  const token = await accessToken();
  return token ? { authorization: `Bearer ${token}` } : {};
}

/** Copy the signed-in fan's profile (handle, code, spending secret) onto this device. */
export async function syncCreator(): Promise<boolean> {
  const headers = await authHeaders();
  if (!headers.authorization) return false;
  const res = await fetch("/api/me", { headers, cache: "no-store" });
  if (!res.ok) return false;
  const me = (await res.json()) as {
    handle: string;
    code: string;
    secret: string;
  };
  writeCreator(me);
  return true;
}

export type AuthError =
  | "wrong_credentials"
  | "email_taken"
  | "username_taken"
  | "invalid_email"
  | "invalid_password"
  | "invalid_username"
  | "failed";

export async function signIn(
  email: string,
  password: string,
): Promise<AuthError | null> {
  const { error } = await auth().auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });
  if (error) return "wrong_credentials";
  return (await syncCreator()) ? null : "failed";
}

export async function register(
  email: string,
  password: string,
  username: string,
): Promise<AuthError | null> {
  const previous = readCreator();
  const res = await fetch("/api/auth/register", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      email,
      password,
      username,
      // A profile made here before accounts existed: carry its coins and clips over.
      claim: previous?.secret
        ? { code: previous.code, secret: previous.secret }
        : undefined,
    }),
  });
  if (!res.ok) {
    const { error } = (await res.json().catch(() => ({}))) as {
      error?: string;
    };
    const known: AuthError[] = [
      "email_taken",
      "username_taken",
      "invalid_email",
      "invalid_password",
      "invalid_username",
    ];
    return known.includes(error as AuthError) ? (error as AuthError) : "failed";
  }
  return signIn(email, password);
}

export async function signOut() {
  if (accountsAvailable) await auth().auth.signOut();
  clearCreator();
}
