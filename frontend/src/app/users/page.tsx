"use client";

import { useCallback, useEffect, useState } from "react";

import { Shell } from "@/components/Shell";
import { Badge, Button, Card, Field, Input, Notice, SectionTitle, Spinner } from "@/components/ui";
import { api } from "@/lib/api";
import { faNum } from "@/lib/format";
import type { User } from "@/lib/types";

export default function UsersPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [form, setForm] = useState({ username: "", name: "", password: "" });
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setUsers(await api<User[]>("/api/users"));
      setError("");
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "فهرست کاربران نیامد.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function createUser() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api("/api/users", { method: "POST", body: JSON.stringify(form) });
      setForm({ username: "", name: "", password: "" });
      setNotice("حساب ساخته شد.");
      await load();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "ساخت حساب انجام نشد.");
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
      setError(problem instanceof Error ? problem.message : "تغییر وضعیت انجام نشد.");
    }
  }

  async function resetPassword(user: User) {
    const password = window.prompt(`گذرواژهٔ تازه برای ${user.username}`);
    if (!password) return;
    try {
      await api(`/api/users/${user.id}`, { method: "PATCH", body: JSON.stringify({ password }) });
      setNotice(`گذرواژهٔ ${user.username} عوض شد.`);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "تغییر گذرواژه انجام نشد.");
    }
  }

  return (
    <Shell title="برچسب‌زنندگان" subtitle="حساب بسازید، دسترسی بدهید و وضعیت هر برچسب‌زن را ببینید.">
      <div className="grid gap-5 xl:grid-cols-[1.7fr_1fr]">
        <Card className="overflow-x-auto">
          <SectionTitle title="فهرست حساب‌ها" hint={`${faNum(users.length)} حساب`} />
          {loading ? <Spinner /> : null}
          {error ? <Notice tone="rose">{error}</Notice> : null}
          {notice ? <Notice tone="green">{notice}</Notice> : null}
          {!loading ? (
            <table className="w-full min-w-[540px] text-right text-sm">
              <thead>
                <tr className="text-[11px] text-slate-400">
                  <th className="pb-3 font-bold">نام</th>
                  <th className="pb-3 font-bold">نام کاربری</th>
                  <th className="pb-3 font-bold">نقش</th>
                  <th className="pb-3 font-bold">داوری‌ها</th>
                  <th className="pb-3 font-bold">وضعیت</th>
                  <th className="pb-3" />
                </tr>
              </thead>
              <tbody>
                {users.map((user) => (
                  <tr key={user.id} className="table-row">
                    <td className="py-3 font-bold text-slate-800">{user.name}</td>
                    <td className="py-3 text-slate-500" dir="ltr">@{user.username}</td>
                    <td className="py-3">
                      <Badge tone={user.role === "admin" ? "brand" : "slate"}>
                        {user.role === "admin" ? "مدیر" : "برچسب‌زن"}
                      </Badge>
                    </td>
                    <td className="py-3 tabular-nums text-slate-600">{faNum(user.annotations ?? 0)}</td>
                    <td className="py-3">
                      {user.is_active === false ? <Badge tone="rose">غیرفعال</Badge> : <Badge tone="green">فعال</Badge>}
                    </td>
                    <td className="py-3">
                      <div className="flex justify-end gap-1">
                        <Button size="sm" variant="ghost" onClick={() => void resetPassword(user)}>
                          گذرواژه
                        </Button>
                        {user.role !== "admin" ? (
                          <Button size="sm" variant="ghost" onClick={() => void toggle(user)}>
                            {user.is_active === false ? "فعال‌سازی" : "غیرفعال"}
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
          <SectionTitle title="حساب تازه" hint="فقط برچسب‌زن ساخته می‌شود." />
          <div className="space-y-3">
            <Field label="نام نمایشی">
              <Input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="مثلاً سارا" />
            </Field>
            <Field label="نام کاربری">
              <Input
                dir="ltr"
                className="text-left"
                value={form.username}
                onChange={(event) => setForm({ ...form, username: event.target.value })}
                placeholder="sara"
              />
            </Field>
            <Field label="گذرواژه" hint="دست‌کم چهار نویسه">
              <Input
                dir="ltr"
                className="text-left"
                value={form.password}
                onChange={(event) => setForm({ ...form, password: event.target.value })}
                placeholder="••••"
              />
            </Field>
            <Button disabled={busy} onClick={() => void createUser()} className="w-full">
              {busy ? "در حال ساخت…" : "ساخت حساب"}
            </Button>
          </div>
        </Card>
      </div>
    </Shell>
  );
}
