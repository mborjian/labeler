"use client";

import { useCallback, useEffect, useState } from "react";

import { Shell } from "@/components/Shell";
import { Badge, Button, Card, Field, Input, Notice, SectionTitle, Select, Spinner } from "@/components/ui";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import type { Role, User } from "@/lib/types";

export default function UsersPage() {
  const { t, n } = useI18n();
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [form, setForm] = useState<{ username: string; name: string; password: string; role: Role }>({
    username: "",
    name: "",
    password: "",
    role: "annotator",
  });
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setUsers(await api<User[]>("/api/users"));
      setError("");
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : t("users.loadFailed"));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  async function createUser() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api("/api/users", { method: "POST", body: JSON.stringify(form) });
      setForm({ username: "", name: "", password: "", role: "annotator" });
      setNotice(t("users.created"));
      await load();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : t("users.createFailed"));
    } finally {
      setBusy(false);
    }
  }

  async function toggle(user: User) {
    try {
      await api(`/api/users/${user.id}`, {
        method: "PATCH",
        body: JSON.stringify({ is_active: !user.is_active }),
      });
      await load();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : t("users.toggleFailed"));
    }
  }

  async function resetPassword(user: User) {
    const password = window.prompt(t("users.resetPrompt", { username: user.username }));
    if (!password) return;
    try {
      await api(`/api/users/${user.id}`, { method: "PATCH", body: JSON.stringify({ password }) });
      setNotice(t("users.resetDone", { username: user.username }));
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : t("users.resetFailed"));
    }
  }

  return (
    <Shell title={t("users.title")}>
      <div className="grid gap-5 xl:grid-cols-[1.7fr_1fr]">
        <Card className="overflow-x-auto">
          <SectionTitle title={t("users.listTitle")} hint={t("users.count", { n: n(users.length) })} />
          {loading ? <Spinner /> : null}
          {error ? <Notice tone="rose">{error}</Notice> : null}
          {notice ? <Notice tone="green">{notice}</Notice> : null}
          {!loading ? (
            <table className="w-full min-w-[540px] text-start text-sm">
              <thead>
                <tr className="text-[11px] text-slate-400">
                  <th className="pb-3 font-bold">{t("users.colName")}</th>
                  <th className="pb-3 font-bold">{t("users.colUsername")}</th>
                  <th className="pb-3 font-bold">{t("users.colRole")}</th>
                  <th className="pb-3 font-bold">{t("users.colVotes")}</th>
                  <th className="pb-3 font-bold">{t("users.colStatus")}</th>
                  <th className="pb-3" />
                </tr>
              </thead>
              <tbody>
                {users.map((user) => (
                  <tr key={user.id} className="table-row">
                    <td className="py-3 font-bold text-slate-800">{user.name}</td>
                    <td className="py-3 text-slate-500" dir="ltr">@{user.username}</td>
                    <td className="py-3">
                      <Badge tone={user.role === "admin" ? "brand" : user.role === "observer" ? "teal" : "slate"}>
                        {user.role === "admin"
                          ? t("users.roleAdmin")
                          : user.role === "observer"
                            ? t("users.roleObserver")
                            : t("users.roleAnnotator")}
                      </Badge>
                    </td>
                    <td className="py-3 tabular-nums text-slate-600">{n(user.annotations ?? 0)}</td>
                    <td className="py-3">
                      {user.is_active === false ? (
                        <Badge tone="rose">{t("users.inactive")}</Badge>
                      ) : (
                        <Badge tone="green">{t("users.active")}</Badge>
                      )}
                    </td>
                    <td className="py-3">
                      <div className="flex justify-end gap-1">
                        <Button size="sm" variant="ghost" onClick={() => void resetPassword(user)}>
                          {t("users.passwordButton")}
                        </Button>
                        {user.role !== "admin" ? (
                          <Button size="sm" variant="ghost" onClick={() => void toggle(user)}>
                            {user.is_active === false ? t("users.activate") : t("users.deactivate")}
                          </Button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : null}
        </Card>

        <Card>
          <SectionTitle title={t("users.newAccount")} hint={t("users.newAccountHint")} />
          <div className="space-y-3">
            <Field label={t("users.displayName")}>
              <Input
                value={form.name}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
                placeholder={t("users.displayNamePlaceholder")}
              />
            </Field>
            <Field label={t("users.colUsername")}>
              <Input
                dir="ltr"
                className="text-left"
                value={form.username}
                onChange={(event) => setForm({ ...form, username: event.target.value })}
                placeholder={t("users.usernamePlaceholder")}
              />
            </Field>
            <Field label={t("users.passwordButton")} hint={t("users.passwordHint")}>
              <Input
                dir="ltr"
                className="text-left"
                value={form.password}
                onChange={(event) => setForm({ ...form, password: event.target.value })}
                placeholder="••••"
              />
            </Field>
            <Field label={t("users.colRole")}>
              <Select
                value={form.role}
                onChange={(event) => setForm({ ...form, role: event.target.value as Role })}
              >
                <option value="annotator">{t("users.roleAnnotator")}</option>
                <option value="observer">{t("users.roleObserver")}</option>
                <option value="admin">{t("users.roleAdmin")}</option>
              </Select>
            </Field>
            <Button disabled={busy} onClick={() => void createUser()} className="w-full">
              {busy ? t("users.creating") : t("users.create")}
            </Button>
          </div>
        </Card>
      </div>
    </Shell>
  );
}
