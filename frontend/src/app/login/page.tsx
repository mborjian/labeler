"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

import { Brand, LanguageSwitch } from "@/components/Shell";
import { Button, Field, Input, Notice } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";

export default function LoginPage() {
  const { signIn } = useAuth();
  const { t } = useI18n();
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const user = await signIn(username.trim(), password);
      router.replace(user.role === "admin" ? "/dashboard" : "/work");
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : t("login.failed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-screen place-items-center px-4 py-10">
      <div className="grid w-full max-w-4xl overflow-hidden rounded-[2rem] border border-white/70 bg-white/85 shadow-[0_40px_90px_-60px_rgba(30,41,59,0.8)] backdrop-blur lg:grid-cols-2">
        <div className="relative hidden flex-col justify-between bg-gradient-to-bl from-brand-700 via-brand-600 to-brand-500 p-10 text-white lg:flex">
          <div className="text-sm font-bold opacity-90">{t("app.name")}</div>
          <div>
            <p className="text-3xl font-black leading-[1.6]">
              {t("login.heroTitle1")}
              <br />
              {t("login.heroTitle2")}
            </p>
            <p className="mt-4 text-sm leading-7 text-white/80">{t("login.heroBody")}</p>
          </div>
          <div className="grid grid-cols-3 gap-3 text-center text-[11px] text-white/80">
            <div className="rounded-2xl bg-white/10 p-3">{t("login.feature1")}</div>
            <div className="rounded-2xl bg-white/10 p-3">{t("login.feature2")}</div>
            <div className="rounded-2xl bg-white/10 p-3">{t("login.feature3")}</div>
          </div>
        </div>

        <div className="p-8 sm:p-12">
          <div className="mb-8 flex items-center justify-between gap-2 lg:hidden">
            <Brand />
            <LanguageSwitch />
          </div>
          <div className="hidden justify-end lg:flex">
            <LanguageSwitch />
          </div>
          <h1 className="text-2xl font-black text-slate-900">{t("login.title")}</h1>
          <p className="mt-2 text-sm text-slate-500">{t("login.body")}</p>

          <form onSubmit={submit} className="mt-8 space-y-4">
            <Field label={t("login.username")}>
              <Input
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                autoComplete="username"
                dir="ltr"
                className="text-left"
                placeholder="username"
                required
              />
            </Field>
            <Field label={t("login.password")}>
              <Input
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="current-password"
                dir="ltr"
                className="text-left"
                placeholder="••••••"
                required
              />
            </Field>
            {error ? <Notice tone="rose">{error}</Notice> : null}
            <Button type="submit" size="lg" className="w-full" disabled={busy}>
              {busy ? t("login.submitting") : t("login.submit")}
            </Button>
          </form>

          <p className="mt-8 text-center text-[11px] leading-6 text-slate-400">{t("login.footer")}</p>
        </div>
      </div>
    </div>
  );
}
