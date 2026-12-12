"use client";

import { useState } from "react";
import { Coin } from "@/components/Coin";
import {
  type AuthError,
  accountsAvailable,
  register,
  signIn,
} from "@/lib/auth-client";

const ERRORS: Record<AuthError, string> = {
  wrong_credentials: "Emailul sau parola nu se potrivesc.",
  email_taken: "Există deja un cont cu emailul ăsta. Intră în cont.",
  username_taken: "Numele ăsta e luat. Încearcă altul.",
  invalid_email: "Emailul nu arată a email.",
  invalid_password: "Parola trebuie să aibă cel puțin 8 caractere.",
  invalid_username:
    "Numele poate avea litere, cifre, punct, liniuță și underscore (2-24 de caractere).",
  failed: "N-a mers. Mai încearcă o dată.",
};

export function AccountForm({
  next,
  initial,
}: {
  next: string;
  initial: "login" | "register";
}) {
  const [mode, setMode] = useState<"login" | "register">(initial);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isRegister = mode === "register";
  const cleanUsername = username.trim().replace(/^@+/, "");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!accountsAvailable)
      return setError("Conturile merg după ce conectăm baza de date.");
    setBusy(true);
    setError(null);
    const problem = isRegister
      ? await register(email, password, cleanUsername)
      : await signIn(email, password);
    if (problem) {
      setError(ERRORS[problem]);
      setBusy(false);
      return;
    }
    // A full navigation so every part of the page sees the new session.
    window.location.assign(next);
  }

  const field =
    "mt-2 w-full rounded-[14px] border border-line bg-surface2 px-4 py-3.5 text-[16px] outline-none placeholder:text-muted/50 focus:border-muted";

  return (
    <div className="w-full max-w-[440px]">
      <h1 className="h-display text-center md:text-[44px]">
        {isRegister ? "Cont nou" : "Intră în cont"}
      </h1>
      {isRegister && (
        <p className="mt-3 flex items-center justify-center gap-2 text-center text-muted">
          <Coin size={20} /> 50 de monede la primul aftermovie
        </p>
      )}

      <div
        role="tablist"
        aria-label="Cont"
        className="mx-auto mt-8 flex w-fit gap-1 rounded-full border border-line bg-surface p-1.5"
      >
        {(
          [
            ["login", "Am cont"],
            ["register", "Cont nou"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={mode === id}
            onClick={() => {
              setMode(id);
              setError(null);
            }}
            className={`h-10 rounded-full px-5 font-display text-[13px] font-bold uppercase tracking-[0.06em] transition-colors duration-200 ease-out ${
              mode === id
                ? "bg-ink text-on-accent"
                : "text-muted hover:text-ink"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <form onSubmit={submit} className="card mt-6 p-5 md:p-7">
        {isRegister && (
          <div className="mb-5">
            <label htmlFor="username" className="label">
              Nume de utilizator
            </label>
            <div className={`${field} flex items-center py-0`}>
              <span className="text-muted">@</span>
              <input
                id="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                maxLength={24}
                required
                placeholder="numele.tau"
                className="ml-1 h-[50px] w-full bg-transparent outline-none placeholder:text-muted/50"
              />
            </div>
            <p className="mt-2 text-[12px] text-muted">
              Așa apari în clasament, în galerie și pe clipuri.
            </p>
          </div>
        )}

        <label htmlFor="email" className="label">
          Email
        </label>
        <input
          id="email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
          required
          placeholder="tu@exemplu.ro"
          className={field}
        />

        <label htmlFor="password" className="label mt-5 block">
          Parolă
        </label>
        <input
          id="password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete={isRegister ? "new-password" : "current-password"}
          minLength={isRegister ? 8 : undefined}
          required
          placeholder={isRegister ? "Cel puțin 8 caractere" : ""}
          className={field}
        />

        {error && (
          <p role="alert" className="mt-4 text-[14px] text-alert">
            {error}
          </p>
        )}

        <button type="submit" className="btn-primary mt-6" disabled={busy}>
          {busy ? "O secundă..." : isRegister ? "Fă-mi cont" : "Intră"}
        </button>
        {isRegister && (
          <p className="mt-3 text-center text-[12px] text-muted">
            Fără email de confirmare. Intri direct.
          </p>
        )}
      </form>
    </div>
  );
}
