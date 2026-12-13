"use client";

import { type FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Logo } from "@/components/icons";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { LanguageToggle } from "@/components/i18n/LanguageToggle";
import { useLoading } from "@/components/layout/LoadingProvider";
import { useI18n } from "@/lib/i18n/context";

type Mode = "login" | "reset";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function LoginForm() {
  const router = useRouter();
  const { setLoading } = useLoading();
  const { t } = useI18n();
  const searchParams = useSearchParams();
  const authError = searchParams.get("error");

  const [mode, setMode] = useState<Mode>("login");
  const [error, setError] = useState<string | null>(
    authError === "reinitialisation" ? t.auth.resetLinkInvalid : null,
  );
  const [info, setInfo] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function redirectByRole(userId: string) {
    const supabase = createClient();
    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", userId)
      .maybeSingle();
    router.push(profile?.role === "coach" ? "/" : "/app");
    router.refresh();
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setInfo(null);

    const form = new FormData(event.currentTarget);
    if (String(form.get("company_url") ?? "").trim()) {
      setInfo(t.auth.resetLinkSent);
      return;
    }

    const email = String(form.get("email") ?? "").trim().toLowerCase();
    const password = String(form.get("password") ?? "");

    if (!EMAIL_RE.test(email)) {
      setError(t.auth.invalidEmail);
      return;
    }
    if (mode === "login" && password.length < 6) {
      setError(t.auth.passwordTooShort);
      return;
    }

    setPending(true);
    setLoading(true);
    const supabase = createClient();

    try {
      if (mode === "reset") {
        const redirectTo = `${window.location.origin}/auth/callback?next=/login/nouveau-mot-de-passe`;
        const { error: resetError } = await supabase.auth.resetPasswordForEmail(
          email,
          { redirectTo },
        );
        if (resetError) {
          setError(resetError.message);
          return;
        }
        setInfo(t.auth.resetLinkSent);
        return;
      }

      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (signInError || !data.user) {
        setError(t.auth.invalidCredentials);
        return;
      }
      await redirectByRole(data.user.id);
    } finally {
      setPending(false);
      setLoading(false);
    }
  }

  function switchMode(next: Mode) {
    setMode(next);
    setError(null);
    setInfo(null);
  }

  const title = mode === "login" ? t.auth.login : t.auth.forgotPassword;

  return (
    <main className="flex min-h-screen items-center justify-center px-6">
      <div className="w-full max-w-sm">
        <div className="flex items-start justify-between gap-4">
          <Logo />
          <div className="flex items-center gap-2">
            <LanguageToggle />
            <ThemeToggle />
          </div>
        </div>
        <h1 className="mt-8 text-2xl font-semibold">{title}</h1>
        <form onSubmit={onSubmit} className="mt-8 flex flex-col gap-4" noValidate>
          <input
            type="text"
            name="company_url"
            tabIndex={-1}
            autoComplete="off"
            aria-hidden
            className="pointer-events-none absolute left-[-9999px] h-0 w-0 opacity-0"
          />
          <label className="text-sm">
            <span className="mb-1.5 block text-ga-muted">{t.common.email}</span>
            <input
              name="email"
              type="email"
              required
              inputMode="email"
              autoComplete="email"
              className="w-full rounded-lg border border-ga-border bg-ga-card px-3 py-2 outline-none focus:border-ga-lime"
            />
          </label>
          {mode === "login" ? (
            <label className="text-sm">
              <span className="mb-1.5 block text-ga-muted">{t.auth.password}</span>
              <input
                name="password"
                type="password"
                required
                minLength={6}
                autoComplete="current-password"
                className="w-full rounded-lg border border-ga-border bg-ga-card px-3 py-2 outline-none focus:border-ga-lime"
              />
            </label>
          ) : null}
          {mode === "login" ? (
            <button
              type="button"
              onClick={() => switchMode("reset")}
              className="-mt-1 self-start text-sm text-ga-muted hover:text-ga-fg"
            >
              {t.auth.forgotPasswordLink}
            </button>
          ) : null}
          {error ? <p className="text-sm text-ga-red">{error}</p> : null}
          {info ? <p className="text-sm text-ga-lime">{info}</p> : null}
          <button
            type="submit"
            disabled={pending}
            className="mt-2 rounded-lg bg-ga-lime px-4 py-2.5 text-sm font-semibold text-black hover:bg-lime-300 disabled:opacity-60"
          >
            {pending ? "…" : mode === "login" ? t.auth.signIn : t.auth.sendLink}
          </button>
        </form>
        {mode === "reset" ? (
          <div className="mt-6 text-sm">
            <button
              type="button"
              onClick={() => switchMode("login")}
              className="text-left text-ga-muted hover:text-ga-fg"
            >
              {t.auth.backToLogin}
            </button>
          </div>
        ) : null}
        <p className="mt-10 text-center text-xs text-ga-muted">
          <Link href="/cgu" className="hover:text-ga-fg">
            {t.auth.terms}
          </Link>
          {" · "}
          <Link href="/rgpd" className="hover:text-ga-fg">
            {t.auth.privacy}
          </Link>
        </p>
      </div>
    </main>
  );
}
