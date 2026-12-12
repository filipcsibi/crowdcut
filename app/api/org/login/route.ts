import { NextResponse } from "next/server";
import { appUrl } from "@/lib/code";
import { ORG_COOKIE, orgKeyMatches } from "@/lib/org";

/** Plain form POST from /org. Sets an httpOnly cookie when the key matches ORG_ADMIN_KEY. */
export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  const key = String(form?.get("key") ?? "");
  const base = appUrl(req);
  if (!orgKeyMatches(key))
    return NextResponse.redirect(`${base}/org?stare=gresit`, 303);

  const res = NextResponse.redirect(`${base}/org`, 303);
  res.cookies.set(ORG_COOKIE, key, {
    httpOnly: true,
    sameSite: "lax",
    secure: base.startsWith("https://"),
    path: "/",
    maxAge: 60 * 60 * 12,
  });
  return res;
}
