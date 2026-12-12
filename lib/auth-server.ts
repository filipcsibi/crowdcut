import "server-only";
import { hasSupabaseAdmin, supabaseAdmin } from "./supabase";

export type AccountCreator = {
  id: string;
  handle: string;
  code: string;
  secret: string;
  points: number;
};

/**
 * Who is calling? Reads the Supabase access token from the Authorization header,
 * has Supabase verify it, and returns the profile tied to that login.
 * The profile is looked up by user id on the server: nothing the browser can
 * edit (like user metadata) takes part in the decision.
 */
export async function creatorFromRequest(
  req: Request,
): Promise<AccountCreator | null> {
  if (!hasSupabaseAdmin) return null;
  const header = req.headers.get("authorization") ?? "";
  const token = header.toLowerCase().startsWith("bearer ")
    ? header.slice(7).trim()
    : "";
  if (!token) return null;

  const db = supabaseAdmin();
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) return null;

  const { data: creator } = await db
    .from("creators")
    .select("id, handle, code, secret, points")
    .eq("user_id", data.user.id)
    .maybeSingle();
  return creator as AccountCreator | null;
}
