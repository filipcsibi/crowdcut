import { NextResponse } from "next/server";
import { creatorFromRequest } from "@/lib/auth-server";

/** The signed-in fan's own profile, including the secret their browser needs to spend coins. */
export async function GET(req: Request) {
  const creator = await creatorFromRequest(req);
  if (!creator)
    return NextResponse.json({ error: "not_signed_in" }, { status: 401 });
  return NextResponse.json(
    {
      handle: creator.handle,
      code: creator.code,
      secret: creator.secret,
      points: creator.points,
    },
    { headers: { "cache-control": "no-store" } },
  );
}
