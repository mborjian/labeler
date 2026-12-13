"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { Shell } from "@/components/Shell";
import { Badge, Button, Card, Field, Input, Notice, SectionTitle, Textarea } from "@/components/ui";
import { api } from "@/lib/api";
import type { ProjectDetail, User } from "@/lib/types";

interface LabelDraft {
  name: string;
  color: string;
  shortcut: string;
  description: string;
}

const COLORS = ["#ef4444", "#10b981", "#6366f1", "#f59e0b", "#0ea5e9", "#a855f7", "#64748b"];

const DEFAULT_LABELS: LabelDraft[] = [
  { name: "کلیک‌بیت", color: "#ef4444", shortcut: "1", description: "تیتر خبر اصلی را پنهان یا بزرگ‌نمایی می‌کند." },
  { name: "غیرکلیک‌بیت", color: "#10b981", shortcut: "2", description: "تیتر خبر را روشن و بی‌اغراق بیان می‌کند." },
];

export default function NewProjectPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [threshold, setThreshold] = useState(0.6);
  const [blind, setBlind] = useState(true);
  const [labels, setLabels] = useState<LabelDraft[]>(DEFAULT_LABELS);
  const [guideline, setGuideline] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [selected, setSelected] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [step, setStep] = useState("");

  useEffect(() => {
    api<User[]>("/api/users")
      .then((rows) => setUsers(rows.filter((row) => row.role === "annotator" && row.is_active !== false)))
      .catch(() => setUsers([]));
  }, []);

  const validLabels = useMemo(() => labels.filter((label) => label.name.trim()), [labels]);

  function updateLabel(index: number, key: keyof LabelDraft, value: string) {
    setLabels((rows) => rows.map((row, position) => (position === index ? { ...row, [key]: value } : row)));
  }

  async function submit() {
    setError("");
    if (!name.trim()) return setError("نام پروژه را بنویسید.");
    if (!validLabels.length) return setError("دست‌کم یک برچسب تعریف کنید.");
    setBusy(true);
    try {
      setStep("ساخت پروژه…");
      const project = await api<ProjectDetail>("/api/projects", {
        method: "POST",
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim(),
          kappa_threshold: threshold,
          blind_mode: blind,
          labels: validLabels,
          guideline,
          annotator_ids: selected,
        }),
      });
      if (file) {
        setStep("بارگذاری دیتاست…");
        const form = new FormData();
        form.append("file", file);
        await api(`/api/projects/${project.id}/dataset`, { method: "POST", body: form });
      }
      router.push(`/projects/${project.id}`);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "ساخت پروژه انجام نشد.");
      setBusy(false);
      setStep("");
    }
  }

  return (
    <Shell
      title="پروژهٔ تازه"
      subtitle="مشخصات پروژه، برچسب‌ها و راهنمای برچسب‌زنی را تعیین کنید و دیتاست خام را بارگذاری کنید."
    >
      <div className="grid gap-5 xl:grid-cols-[1.6fr_1fr]">
        <div className="space-y-5">
          <Card>
            <SectionTitle title="مشخصات پروژه" hint="این اطلاعات در داشبورد و صفحهٔ برچسب‌زن دیده می‌شود." />
            <div className="grid gap-4">
              <Field label="نام پروژه">
                <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="مثلاً کلیک‌بیت تیتر خبر فارسی" />
              </Field>
              <Field label="توضیح کوتاه" hint="اختیاری">
                <Textarea
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  className="min-h-20"
                  placeholder="هدف پروژه و دامنهٔ داده"
                />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="آستانهٔ کاپا" hint="بالاتر از این عدد، فاز تک‌برچسب‌زن پیشنهاد می‌شود.">
                  <div className="flex items-center gap-3">
                    <input
                      type="range"
                      min={0.3}
                      max={0.9}
                      step={0.05}
                      value={threshold}
                      onChange={(event) => setThreshold(Number(event.target.value))}
                      className="w-full accent-brand-600"
                    />
                    <span className="w-12 rounded-xl bg-brand-50 py-1 text-center text-sm font-black text-brand-700">
                      {threshold.toFixed(2)}
                    </span>
                  </div>
                </Field>
                <Field label="حالت کور" hint="نام منبع و تاریخ به برچسب‌زن نشان داده نمی‌شود.">
                  <button
                    type="button"
                    onClick={() => setBlind((value) => !value)}
                    className={`flex w-full items-center justify-between rounded-2xl border px-4 py-2.5 text-sm font-bold transition ${
                      blind ? "border-brand-200 bg-brand-50 text-brand-700" : "border-slate-200 bg-white text-slate-500"
                    }`}
                  >
                    {blind ? "فعال — فقط متن تیتر" : "خاموش — منبع هم دیده می‌شود"}
                    <span className={`h-5 w-9 rounded-full p-0.5 ${blind ? "bg-brand-600" : "bg-slate-300"}`}>
                      <span className={`block size-4 rounded-full bg-white transition ${blind ? "-translate-x-4" : ""}`} />
                    </span>
                  </button>
                </Field>
              </div>
            </div>
          </Card>

          <Card>
            <SectionTitle
              title="برچسب‌ها"
              hint="برای هر برچسب نام، رنگ و کلید میان‌بر تعیین کنید."
              action={
                <Button
                  variant="soft"
                  size="sm"
                  onClick={() => setLabels((rows) => [...rows, { name: "", color: COLORS[rows.length % COLORS.length], shortcut: String(rows.length + 1), description: "" }])}
                >
                  افزودن برچسب
                </Button>
              }
            />
            <div className="space-y-3">
              {labels.map((label, index) => (
                <div key={index} className="rounded-2xl border border-slate-100 p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      value={label.name}
                      onChange={(event) => updateLabel(index, "name", event.target.value)}
                      placeholder="نام برچسب"
                      className="field flex-1"
                    />
                    <input
                      value={label.shortcut}
                      onChange={(event) => updateLabel(index, "shortcut", event.target.value)}
                      className="field w-16 text-center"
                      placeholder="کلید"
                    />
                    <button
                      type="button"
                      onClick={() => setLabels((rows) => rows.filter((_, position) => position !== index))}
                      className="rounded-xl px-2 py-2 text-xs font-bold text-rose-500 hover:bg-rose-50"
                    >
                      حذف
                    </button>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {COLORS.map((color) => (
                      <button
                        key={color}
                        type="button"
                        onClick={() => updateLabel(index, "color", color)}
                        className={`size-6 rounded-full transition ${label.color === color ? "ring-2 ring-slate-900 ring-offset-2" : ""}`}
                        style={{ backgroundColor: color }}
                        aria-label={`رنگ ${color}`}
                      />
                    ))}
                    <input
                      value={label.description}
                      onChange={(event) => updateLabel(index, "description", event.target.value)}
                      placeholder="تعریف کوتاه برچسب"
                      className="field mt-1 w-full text-xs"
                    />
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <SectionTitle title="راهنمای برچسب‌زنی" hint="برچسب‌زنندگان این متن را می‌خوانند. بعداً قابل به‌روزرسانی است." />
            <Textarea
              value={guideline}
              onChange={(event) => setGuideline(event.target.value)}
              className="min-h-40"
              placeholder={"تعریف هر برچسب، مثال مثبت و منفی، و قاعدهٔ موارد مرزی.\nمثلاً: پرسش واقعی در تیتر کلیک‌بیت نیست."}
            />
          </Card>
        </div>

        <div className="space-y-5">
          <Card>
            <SectionTitle title="دیتاست خام" hint="JSONL، JSON یا CSV" />
            <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/60 px-4 py-8 text-center transition hover:border-brand-300 hover:bg-brand-50/40">
              <span className="text-2xl">⇪</span>
              <span className="text-sm font-bold text-slate-700">{file ? file.name : "فایل را انتخاب کنید"}</span>
              <span className="text-[11px] text-slate-400">
                ستون‌های شناخته‌شده: title، lead، source، url، date، category
              </span>
              <input
                type="file"
                accept=".jsonl,.json,.ndjson,.csv"
                className="hidden"
                onChange={(event) => setFile(event.target.files?.[0] ?? null)}
              />
            </label>
            <p className="mt-3 text-[11px] leading-6 text-slate-400">
              تکرارها هنگام بارگذاری حذف می‌شوند. فایل اصلی تغییر نمی‌کند.
            </p>
          </Card>

          <Card>
            <SectionTitle title="برچسب‌زنندگان" hint="بعداً هم می‌توانید تغییر دهید." />
            {users.length === 0 ? (
              <Notice tone="amber">
                هنوز برچسب‌زنی ساخته نشده است. از صفحهٔ برچسب‌زنندگان حساب بسازید.
              </Notice>
            ) : (
              <div className="space-y-2">
                {users.map((user) => {
                  const active = selected.includes(user.id);
                  return (
                    <button
                      key={user.id}
                      type="button"
                      onClick={() =>
                        setSelected((rows) =>
                          active ? rows.filter((id) => id !== user.id) : [...rows, user.id],
                        )
                      }
                      className={`flex w-full items-center justify-between rounded-2xl border px-3 py-2 text-sm transition ${
                        active ? "border-brand-200 bg-brand-50 text-brand-700" : "border-slate-100 text-slate-600"
                      }`}
                    >
                      <span className="font-bold">{user.name}</span>
                      <span className="text-[11px]">@{user.username}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </Card>

          <Card>
            <SectionTitle title="آمادهٔ ساخت" />
            <div className="mb-4 flex flex-wrap gap-2 text-[11px]">
              <Badge tone="brand">{validLabels.length} برچسب</Badge>
              <Badge tone={file ? "green" : "slate"}>{file ? "دیتاست انتخاب شد" : "بدون دیتاست"}</Badge>
              <Badge tone="teal">آستانهٔ {threshold.toFixed(2)}</Badge>
            </div>
            {error ? <Notice tone="rose">{error}</Notice> : null}
            {step ? <p className="mt-3 text-xs text-brand-600">{step}</p> : null}
            <Button onClick={submit} disabled={busy} className="mt-4 w-full" size="lg">
              {busy ? "در حال ساخت…" : "ساخت پروژه"}
            </Button>
          </Card>
        </div>
      </div>
    </Shell>
  );
}
