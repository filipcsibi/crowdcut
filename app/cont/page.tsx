import { AccountForm } from "./AccountForm";

export default async function AccountPage({
  searchParams,
}: PageProps<"/cont">) {
  const { next, mod } = await searchParams;
  // Only ever send people back to a page of this site.
  const target =
    typeof next === "string" && next.startsWith("/") && !next.startsWith("//")
      ? next
      : "/campanii";
  return (
    <main className="page flex flex-1 flex-col items-center pb-24 pt-10 md:justify-center md:pt-6">
      <AccountForm
        next={target}
        initial={mod === "nou" ? "register" : "login"}
      />
    </main>
  );
}
