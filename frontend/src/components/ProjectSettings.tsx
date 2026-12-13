"use client";

import { useEffect, useState } from "react";

import { Badge, Button, Card, Field, Input, Notice, Progress, SectionTitle, Select, Textarea } from "@/components/ui";
import { api, downloadFile } from "@/lib/api";
import { faDate, faNum, percent } from "@/lib/format";
import type { Label, ProjectDetail, User } from "@/lib/types";

const COLORS = ["#ef4444", "#10b981", "#6366f1", "#f59e0b", "#0ea5e9", "#a855f7", "#64748b"];

export function LabelsTab({ project, reload }: { project: ProjectDetail; reload: () => Promise<void> }) {
  const [drafts, setDrafts] = useState<Record<number, Label>>({});
  const [fresh, setFresh] = useState({ name: "", color: COLORS[2], description: "" });
  const [message, setMessage] = useState("");

  useEffect(() => {
    setDrafts(Object.fromEntries(project.labels.map((label) => [label.id, { ...label }])));
  }, [project.labels]);

  async function save(label: Label) {
    try {
      await api(`/api/labels/${label.id}`, { method: "PATCH", body: JSON.stringify(label) });
      await reload();
      setMessage("برچسب ذخیره شد.");
    } catch (problem) {
      setMessage(problem instanceof Error ? problem.message : "ذخیره نشد.");
    }
  }

  async function remove(label: Label) {
    if (!window.confirm(`برچسب «${label.name}» حذف شود؟`)) return;
    try {
      await api(`/api/labels/${label.id}`, { method: "DELETE" });
      await reload();
    } catch (problem) {
      setMessage(problem instanceof Error ? problem.message : "حذف نشد.");
    }
  }

  async function add() {
    if (!fresh.name.trim()) return;
    try {
      await api(`/api/projects/${project.id}/labels`, {
        method: "POST",
        body: JSON.stringify({ ...fresh, shortcut: String(project.labels.length + 1) }),
      });
      setFresh({ name: "", color: COLORS[2], description: "" });
      await reload();
    } catch (problem) {
      setMessage(problem instanceof Error ? problem.message : "افزودن نشد.");
    }
  }

  return (
    <div className="space-y-5">
      <Card>
        <SectionTitle title="برچسب‌ها" hint="تعریف هر برچسب را روشن بنویسید؛ برچسب‌زن آن را کنار کارت می‌بیند." />
        {message ? <Notice tone="brand">{message}</Notice> : null}
        <div className="mt-4 space-y-3">
          {project.labels.map((label) => {
            const draft = drafts[label.id] ?? label;
            return (
              <div key={label.id} className="rounded-2xl border border-slate-100 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="size-4 rounded-full" style={{ backgroundColor: draft.color }} />
                  <Input
                    value={draft.name}
                    onChange={(event) => setDrafts({ ...drafts, [label.id]: { ...draft, name: event.target.value } })}
                    className="flex-1"
                  />
                  <Input
                    value={draft.shortcut}
                    onChange={(event) => setDrafts({ ...drafts, [label.id]: { ...draft, shortcut: event.target.value } })}
                    className="w-16 text-center"
                  />
                  <Button size="sm" variant="soft" onClick={() => void save(draft)}>
                    ذخیره
                  </Button>
                  <Button size="sm" variant="danger" onClick={() => void remove(label)}>
                    حذف
                  </Button>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {COLORS.map((color) => (
                    <button
                      key={color}
                      type="button"
                      onClick={() => setDrafts({ ...drafts, [label.id]: { ...draft, color } })}
                      className={`size-5 rounded-full ${draft.color === color ? "ring-2 ring-slate-900 ring-offset-2" : ""}`}
                      style={{ backgroundColor: color }}
                      aria-label={color}
                    />
                  ))}
                  <Input
                    value={draft.description}
                    onChange={(event) => setDrafts({ ...drafts, [label.id]: { ...draft, description: event.target.value } })}
                    className="mt-1 w-full text-xs"
                    placeholder="تعریف برچسب"
                  />
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      <Card>
        <SectionTitle title="افزودن برچسب" />
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-40 flex-1">
            <Field label="نام">
              <Input value={fresh.name} onChange={(event) => setFresh({ ...fresh, name: event.target.value })} />
            </Field>
          </div>
          <div className="flex gap-1 pb-1">
            {COLORS.map((color) => (
              <button
                key={color}
                type="button"
                onClick={() => setFresh({ ...fresh, color })}
                className={`size-6 rounded-full ${fresh.color === color ? "ring-2 ring-slate-900 ring-offset-2" : ""}`}
                style={{ backgroundColor: color }}
                aria-label={color}
              />
            ))}
          </div>
          <Button onClick={() => void add()}>افزودن</Button>
        </div>
      </Card>
    </div>
  );
}

export function GuidelineTab({ project, reload }: { project: ProjectDetail; reload: () => Promise<void> }) {
  const [content, setContent] = useState(project.guideline?.content ?? "");
  const [history, setHistory] = useState<{ version: number; content: string; created_at: string }[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setContent(project.guideline?.content ?? "");
    api<{ history: { version: number; content: string; created_at: string }[] }>(
      `/api/projects/${project.id}/guideline`,
    )
      .then((data) => setHistory(data.history))
      .catch(() => setHistory([]));
  }, [project.id, project.guideline?.content]);

  async function save() {
    setBusy(true);
    try {
      const result = await api<{ version: number }>(`/api/projects/${project.id}/guideline`, {
        method: "PUT",
        body: JSON.stringify({ content }),
      });
      setMessage(`نسخهٔ ${faNum(result.version)} ذخیره شد. فازهای تازه با همین نسخه اجرا می‌شوند.`);
      await reload();
    } catch (problem) {
      setMessage(problem instanceof Error ? problem.message : "ذخیره نشد.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-5 xl:grid-cols-[1.6fr_1fr]">
      <Card>
        <SectionTitle
          title="راهنمای برچسب‌زنی"
          hint={
            project.guideline
              ? `نسخهٔ ${faNum(project.guideline.version)} — ${faDate(project.guideline.created_at)}`
              : "هنوز نوشته نشده"
          }
        />
        {message ? <Notice tone="green">{message}</Notice> : null}
        <Textarea value={content} onChange={(event) => setContent(event.target.value)} className="mt-4 min-h-72" />
        <div className="mt-4 flex items-center justify-between">
          <p className="text-[11px] text-slate-400">
            هر ذخیره، نسخهٔ تازه می‌سازد. برای فاز تازه لازم است نسخه تغییر کرده باشد.
          </p>
          <Button onClick={() => void save()} disabled={busy}>
            {busy ? "در حال ذخیره…" : "ذخیرهٔ نسخهٔ تازه"}
          </Button>
        </div>
      </Card>

      <Card>
        <SectionTitle title="تاریخچهٔ نسخه‌ها" />
        <div className="space-y-2">
          {history.map((row) => (
            <details key={row.version} className="rounded-2xl border border-slate-100 p-3">
              <summary className="cursor-pointer text-xs font-bold text-slate-600">
                نسخهٔ {faNum(row.version)} — {faDate(row.created_at)}
              </summary>
              <p className="mt-2 whitespace-pre-wrap text-[11px] leading-6 text-slate-500">{row.content}</p>
            </details>
          ))}
          {history.length === 0 ? <p className="text-xs text-slate-400">تاریخچه‌ای نیست.</p> : null}
        </div>
      </Card>
    </div>
  );
}

export function TeamTab({ project, reload }: { project: ProjectDetail; reload: () => Promise<void> }) {
  const [users, setUsers] = useState<User[]>([]);
  const [selected, setSelected] = useState<number[]>(project.annotators.map((row) => row.id));
  const [form, setForm] = useState({ username: "", name: "", password: "" });
  const [message, setMessage] = useState("");

  useEffect(() => {
    setSelected(project.annotators.map((row) => row.id));
  }, [project.annotators]);

  useEffect(() => {
    api<User[]>("/api/users")
      .then((rows) => setUsers(rows.filter((row) => row.role === "annotator")))
      .catch(() => setUsers([]));
  }, []);

  async function save() {
    try {
      await api(`/api/projects/${project.id}/annotators`, {
        method: "PUT",
        body: JSON.stringify({ user_ids: selected }),
      });
      await reload();
      setMessage("اعضای پروژه ذخیره شد.");
    } catch (problem) {
      setMessage(problem instanceof Error ? problem.message : "ذخیره نشد.");
    }
  }

  async function createUser() {
    try {
      await api("/api/users", { method: "POST", body: JSON.stringify(form) });
      setForm({ username: "", name: "", password: "" });
      const rows = await api<User[]>("/api/users");
      setUsers(rows.filter((row) => row.role === "annotator"));
      setMessage("حساب ساخته شد؛ حالا می‌توانید عضو پروژه کنید.");
    } catch (problem) {
      setMessage(problem instanceof Error ? problem.message : "ساخت حساب انجام نشد.");
    }
  }

  return (
    <div className="grid gap-5 xl:grid-cols-[1.4fr_1fr]">
      <Card>
        <SectionTitle title="اعضای پروژه" hint="فقط اعضا می‌توانند آیتم‌های این پروژه را برچسب بزنند." />
        {message ? <Notice tone="brand">{message}</Notice> : null}
        <div className="mt-4 space-y-2">
          {users.map((user) => {
            const active = selected.includes(user.id);
            return (
              <button
                key={user.id}
                type="button"
                onClick={() =>
                  setSelected((rows) => (active ? rows.filter((id) => id !== user.id) : [...rows, user.id]))
                }
                className={`flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-sm transition ${
                  active ? "border-brand-200 bg-brand-50 text-brand-700" : "border-slate-100 text-slate-600"
                }`}
              >
                <span className="font-bold">{user.name}</span>
                <span className="flex items-center gap-3 text-[11px]">
                  <span dir="ltr">@{user.username}</span>
                  <span className={`grid size-5 place-items-center rounded-full text-white ${active ? "bg-brand-600" : "bg-slate-200"}`}>
                    ✓
                  </span>
                </span>
              </button>
            );
          })}
          {users.length === 0 ? <p className="text-xs text-slate-400">برچسب‌زنی ساخته نشده است.</p> : null}
        </div>
        <Button className="mt-4" onClick={() => void save()}>
          ذخیرهٔ اعضا
        </Button>
      </Card>

      <Card>
        <SectionTitle title="برچسب‌زن تازه" hint="ساخت حساب و افزودن به همین پروژه" />
        <div className="space-y-3">
          <Field label="نام نمایشی">
            <Input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
          </Field>
          <Field label="نام کاربری">
            <Input dir="ltr" className="text-left" value={form.username} onChange={(event) => setForm({ ...form, username: event.target.value })} />
          </Field>
          <Field label="گذرواژه">
            <Input dir="ltr" className="text-left" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} />
          </Field>
          <Button variant="soft" className="w-full" onClick={() => void createUser()}>
            ساخت حساب
          </Button>
        </div>
      </Card>
    </div>
  );
}

export function ExportTab({ project }: { project: ProjectDetail }) {
  const [onlyComplete, setOnlyComplete] = useState(true);
  const [dropDisagreements, setDropDisagreements] = useState(false);
  const [dedupe, setDedupe] = useState(true);
  const [balance, setBalance] = useState(false);
  const [cap, setCap] = useState(0);
  const [format, setFormat] = useState("jsonl");
  const [preview, setPreview] = useState<{ rows: number; by_label: Record<string, number>; dropped: Record<string, number>; cap_per_label?: number } | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  function query() {
    return new URLSearchParams({
      only_complete: String(onlyComplete),
      drop_disagreements: String(dropDisagreements),
      dedupe: String(dedupe),
      balance: String(balance),
      max_per_label: String(cap),
      format,
    }).toString();
  }

  async function runPreview() {
    try {
      setPreview(await api(`/api/projects/${project.id}/export/preview?${query()}`));
      setMessage("");
    } catch (problem) {
      setMessage(problem instanceof Error ? problem.message : "پیش‌نمایش نیامد.");
    }
  }

  async function runDownload() {
    setBusy(true);
    try {
      await downloadFile(`/api/projects/${project.id}/export?${query()}`,
        `${project.name.replace(/\s+/g, "-")}-export.${format}`);
    } catch (problem) {
      setMessage(problem instanceof Error ? problem.message : "دانلود انجام نشد.");
    } finally {
      setBusy(false);
    }
  }

  const total = Object.values(preview?.by_label ?? {}).reduce((sum, value) => sum + value, 0);

  return (
    <div className="grid gap-5 xl:grid-cols-[1.4fr_1fr]">
      <Card>
        <SectionTitle title="شرایط خروجی" hint="داده پس از اعمال این گزینه‌ها ساخته می‌شود." />
        <div className="space-y-3">
          {[
            { label: "فقط آیتم‌های برچسب‌خورده", value: onlyComplete, set: setOnlyComplete, hint: "آیتم بدون برچسب کنار گذاشته شود." },
            { label: "حذف موارد اختلافی", value: dropDisagreements, set: setDropDisagreements, hint: "آیتمی که همهٔ برچسب‌زن‌ها یکسان نزده‌اند حذف شود." },
            { label: "حذف تکرار متنی", value: dedupe, set: setDedupe, hint: "متن یکسان فقط یک بار بیاید." },
            { label: "متوازن کردن کلاس‌ها", value: balance, set: setBalance, hint: "هر کلاس به اندازهٔ کم‌جمعیت‌ترین کلاس کاهش یابد." },
          ].map((row) => (
            <button
              key={row.label}
              type="button"
              onClick={() => row.set(!row.value)}
              className={`flex w-full items-start justify-between gap-4 rounded-2xl border px-4 py-3 text-right transition ${
                row.value ? "border-brand-200 bg-brand-50/70" : "border-slate-100 bg-white"
              }`}
            >
              <span>
                <span className="block text-sm font-bold text-slate-800">{row.label}</span>
                <span className="mt-0.5 block text-[11px] text-slate-400">{row.hint}</span>
              </span>
              <span className={`mt-1 grid size-5 shrink-0 place-items-center rounded-full text-white ${row.value ? "bg-brand-600" : "bg-slate-200"}`}>✓</span>
            </button>
          ))}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="سقف هر کلاس" hint="صفر یعنی خودکار">
              <Input type="number" min={0} value={cap} onChange={(event) => setCap(Number(event.target.value))} />
            </Field>
            <Field label="قالب فایل">
              <Select value={format} onChange={(event) => setFormat(event.target.value)}>
                <option value="jsonl">JSONL</option>
                <option value="csv">CSV</option>
              </Select>
            </Field>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => void runPreview()}>
            پیش‌نمایش شمارش
          </Button>
          <Button onClick={() => void runDownload()} disabled={busy}>
            {busy ? "در حال ساخت…" : "دانلود خروجی"}
          </Button>
        </div>
        {message ? <div className="mt-3"><Notice tone="rose">{message}</Notice></div> : null}
      </Card>

      <Card>
        <SectionTitle title="پیش‌نمایش" hint={preview ? `${faNum(preview.rows)} سطر` : "هنوز اجرا نشده"} />
        {preview ? (
          <div className="space-y-3">
            {Object.entries(preview.by_label).map(([label, count]) => (
              <div key={label}>
                <div className="mb-1 flex justify-between text-xs">
                  <span className="font-bold text-slate-700">{label || "بدون برچسب"}</span>
                  <span className="text-slate-500">{faNum(count)}</span>
                </div>
                <Progress value={total ? (count / total) * 100 : 0} tone="mint" />
              </div>
            ))}
            {preview.cap_per_label ? (
              <Badge tone="amber">سقف هر کلاس: {faNum(preview.cap_per_label)}</Badge>
            ) : null}
            {Object.entries(preview.dropped).map(([key, value]) => (
              <p key={key} className="text-[11px] text-slate-400">
                کنارگذاشته‌شده ({{ unlabeled: "بدون برچسب", disagreement: "اختلافی", duplicate: "تکراری" }[key] ?? key}):{" "}
                {faNum(value)}
              </p>
            ))}
            <p className="text-[11px] text-slate-400">پوشش: {percent(project.stats.items ? (preview.rows / project.stats.items) * 100 : 0)} از کل داده</p>
          </div>
        ) : (
          <p className="text-xs leading-6 text-slate-400">
            با کلیک روی «پیش‌نمایش شمارش»، تعداد سطرهای خروجی و سهم هر برچسب را می‌بینید.
          </p>
        )}
      </Card>
    </div>
  );
}
