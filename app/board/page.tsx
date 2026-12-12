import { headers } from "next/headers";
import QRCode from "qrcode";
import { getLeaderboard } from "@/lib/data";
import { hasSupabase } from "@/lib/supabase";
import { BoardLive } from "./BoardLive";

export const dynamic = "force-dynamic";

export default async function BoardPage() {
  const h = await headers();
  const origin =
    process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") ??
    `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;

  const [rows, qr] = await Promise.all([
    getLeaderboard(8),
    QRCode.toString(`${origin}/`, {
      type: "svg",
      margin: 0,
      color: { dark: "#0A0A0B", light: "#F5F5F2" },
    }),
  ]);

  return (
    <BoardLive
      initialRows={rows}
      qrSvg={qr}
      joinUrl={origin.replace(/^https?:\/\//, "")}
      live={hasSupabase}
    />
  );
}
