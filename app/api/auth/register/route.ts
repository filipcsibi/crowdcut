import { NextResponse } from "next/server";
import { z } from "zod";
import { makeCode } from "@/lib/code";
import { CodeSchema, HandleSchema } from "@/lib/creators";
import { hasSupabaseAdmin, supabaseAdmin } from "@/lib/supabase";

const Body = z.object({
  email: z.string().trim().toLowerCase().email().max(200),
  password: z.string().min(8).max(200),
  username: HandleSchema,
  /** A profile made on this device before accounts existed: keep its coins and clips. */
  claim: z.object({ code: CodeSchema, secret: z.string().uuid() }).optional(),
});

/**
 * Create an account: email, password, username. The login is created on the
 * server already confirmed, so no verification email is sent and the fan can
 * sign in straight away.
 */
export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0];
    return NextResponse.json(
      { error: `invalid_${String(field ?? "body")}` },
      { status: 400 },
    );
  }
  if (!hasSupabaseAdmin)
    return NextResponse.json({ error: "demo" }, { status: 503 });
  const { email, password, username, claim } = parsed.data;
  const db = supabaseAdmin();

  // Friendly check first; the unique index is what actually guarantees it.
  const { data: clash } = await db
    .from("creators")
    .select("id")
    .ilike("handle", username.replace(/[\\%_]/g, "\\$&"))
    .not("user_id", "is", null)
    .limit(1);
  if (clash?.length)
    return NextResponse.json({ error: "username_taken" }, { status: 409 });

  const { data: created, error: createError } = await db.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (createError || !created.user) {
    const taken = /already|registered|exists/i.test(createError?.message ?? "");
    return NextResponse.json(
      { error: taken ? "email_taken" : "signup_failed" },
      { status: taken ? 409 : 500 },
    );
  }
  const userId = created.user.id;

  try {
    let attached = false;
    if (claim) {
      const { data } = await db
        .from("creators")
        .update({ user_id: userId, handle: username })
        .eq("code", claim.code)
        .eq("secret", claim.secret)
        .is("user_id", null)
        .select("id");
      attached = Boolean(data?.length);
    }
    for (let attempt = 0; !attached && attempt < 5; attempt++) {
      const { error } = await db
        .from("creators")
        .insert({ handle: username, code: makeCode(), user_id: userId });
      if (!error) attached = true;
      else if (error.code !== "23505") throw new Error(error.message);
      else if (/username|handle/i.test(error.message))
        throw new Error("username_taken");
    }
    if (!attached) throw new Error("profile_failed");
  } catch (e) {
    // No login without a profile: undo the half-made account.
    await db.auth.admin.deleteUser(userId);
    const taken = (e as Error).message === "username_taken";
    return NextResponse.json(
      { error: taken ? "username_taken" : "signup_failed" },
      { status: taken ? 409 : 500 },
    );
  }
  return NextResponse.json({ ok: true });
}
