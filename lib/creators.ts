import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { makeCode } from "./code";

export const HandleSchema = z
  .string()
  .trim()
  .transform((h) => h.replace(/^@+/, ""))
  .pipe(
    z
      .string()
      .min(2)
      .max(24)
      .regex(/^[\p{L}\p{N}._-]+$/u),
  );

export const CodeSchema = z.string().regex(/^[A-Z0-9]{6}$/);

/** `secret` is only present when the creator was just created. */
export type CreatorRef = {
  id: string;
  handle: string;
  code: string;
  secret?: string;
};

/** Returning fan (code kept in localStorage) or a brand-new creator. No signup. */
export async function getOrCreateCreator(
  db: SupabaseClient,
  handle: string,
  code?: string,
): Promise<CreatorRef> {
  if (code) {
    const { data } = await db
      .from("creators")
      .select("id, handle, code")
      .eq("code", code)
      .maybeSingle();
    if (data) {
      if (data.handle !== handle)
        await db.from("creators").update({ handle }).eq("id", data.id);
      return { ...data, handle };
    }
  }
  for (let attempt = 0; attempt < 5; attempt++) {
    const { data, error } = await db
      .from("creators")
      .insert({ handle, code: makeCode() })
      .select("id, handle, code, secret")
      .single();
    if (data) return data;
    if (error?.code !== "23505")
      throw new Error(error?.message ?? "creator insert failed");
  }
  throw new Error("code collision");
}
