"use client";

import { useRouter } from "next/navigation";
import { useSyncExternalStore } from "react";
import { signOut } from "@/lib/auth-client";
import { readCreator, subscribeCreator } from "@/lib/creator-store";

/** Only shown on your own profile. */
export function SignOutButton({ code }: { code: string }) {
  const mine = useSyncExternalStore(
    subscribeCreator,
    () => readCreator()?.code === code,
    () => false,
  );
  const router = useRouter();
  if (!mine) return null;
  return (
    <button
      type="button"
      className="btn-ghost mt-4"
      onClick={async () => {
        await signOut();
        router.push("/");
        router.refresh();
      }}
    >
      Ieși din cont
    </button>
  );
}
