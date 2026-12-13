"use client";

import { FormEvent, useState } from "react";

import { Shell } from "@/components/Shell";
import { Button, Card, Field, Input, Notice, SectionTitle, Spinner } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import type { User } from "@/lib/types";

function AccountCard({ user }: { user: User }) {
  const { refresh } = useAuth();
  const { t } = useI18n();
  const [name, setName] = useState(user.name);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api<User>("/api/auth/me", { method: "PATCH", body: JSON.stringify({ name }) });
      await refresh();
      setNotice(t("profile.saved"));
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : t("profile.saveFailed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <SectionTitle title={t("profile.accountTitle")} hint={t("profile.accountHint")} />
      <form onSubmit={save} className="space-y-3">
        <Field label={t("profile.username")}>
          <Input value={user.username} readOnly dir="ltr" className="text-left text-slate-400" />
        </Field>
        <Field label={t("profile.displayName")}>
          <Input value={name} onChange={(event) => setName(event.target.value)} required />
        </Field>
        {error ? <Notice tone="rose">{error}</Notice> : null}
        {notice ? <Notice tone="green">{notice}</Notice> : null}
        <Button type="submit" disabled={busy} className="w-full">
          {busy ? t("common.saving") : t("common.save")}
        </Button>
      </form>
    </Card>
  );
}

function PasswordCard() {
  const { t } = useI18n();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api("/api/auth/me/password", {
        method: "POST",
        body: JSON.stringify({ current_password: current, new_password: next }),
      });
      setCurrent("");
      setNext("");
      setNotice(t("profile.passwordChanged"));
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : t("profile.passwordFailed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <SectionTitle title={t("profile.passwordTitle")} hint={t("profile.passwordHint")} />
      <form onSubmit={save} className="space-y-3">
        <Field label={t("profile.currentPassword")}>
          <Input
            type="password"
            value={current}
            onChange={(event) => setCurrent(event.target.value)}
            autoComplete="current-password"
            required
          />
        </Field>
        <Field label={t("profile.newPassword")} hint={t("users.passwordHint")}>
          <Input
            type="password"
            value={next}
            onChange={(event) => setNext(event.target.value)}
            autoComplete="new-password"
            required
          />
        </Field>
        {error ? <Notice tone="rose">{error}</Notice> : null}
        {notice ? <Notice tone="green">{notice}</Notice> : null}
        <Button type="submit" disabled={busy} className="w-full">
          {busy ? t("common.saving") : t("profile.changePassword")}
        </Button>
      </form>
    </Card>
  );
}

export default function ProfilePage() {
  const { user } = useAuth();
  const { t } = useI18n();

  return (
    <Shell title={t("profile.title")}>
      {user ? (
        <div className="grid gap-5 lg:grid-cols-2">
          <AccountCard user={user} />
          <PasswordCard />
        </div>
      ) : (
        <Spinner />
      )}
    </Shell>
  );
}
