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
      router.replace(user.role === "annotator" ? "/work" : "/dashboard");
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : t("login.failed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-screen place-items-center px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-4 flex items-center justify-between gap-2">
          <Brand compact />
          <LanguageSwitch />
        </div>
        <div className="rounded-[2rem] border border-white/70 bg-white/85 p-8 shadow-[0_40px_90px_-60px_rgba(30,41,59,0.8)] backdrop-blur sm:p-10">
          <form onSubmit={submit} className="space-y-4">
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
        </div>
      </div>
    </div>
  );
}
