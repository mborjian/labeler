"use client";

import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { ExportTab, GuidelineTab, LabelsTab, TeamTab } from "@/components/ProjectSettings";
import { Shell } from "@/components/Shell";
import { Badge, Button, Card, Empty, Field, Input, Notice, Progress, SectionTitle, Spinner, Stat } from "@/components/ui";
import { api } from "@/lib/api";
import { faDate, faNum, kappaTone, percent } from "@/lib/format";
import type { Phase, ProjectDetail } from "@/lib/types";

type Tab = "overview" | "phases" | "labels" | "guideline" | "team" | "export";

const TABS: { key: Tab; label: string }[] = [
  { key: "overview", label: "نمای کلی" },
  { key: "phases", label: "فازها" },
  { key: "labels", label: "برچسب‌ها" },
  { key: "guideline", label: "راهنما" },
  { key: "team", label: "برچسب‌زنان" },
  { key: "export", label: "خروجی" },
];

export default function ProjectPage() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const [project, setProject] = useState<ProjectDetail | null>(null);
  const [tab, setTab] = useState<Tab>("overview");
  const [error, setError] = useState("");

  const reload = useCallback(async () => {
    try {
      setProject(await api<ProjectDetail>(`/api/projects/${id}`));
      setError("");
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "پروژه نیامد.");
    }
  }, [id]);

  useEffect(() => {
    void reload();
  }, [reload]);

  if (!project) {
    return (
      <Shell title="پروژه">
        {error ? <Notice tone="rose">{error}</Notice> : <Spinner />}
      </Shell>
    );
  }

  const stats = project.stats;
  const progress = stats.items ? (stats.annotated / stats.items) * 100 : 0;
  const closed = stats.phases.filter((phase) => phase.status === "closed");
  const latestClosed = closed[closed.length - 1];

  return (
    <Shell
      title={project.name}
      subtitle={project.description || "مدیریت داده، فازها، برچسب‌ها و خروجی"}
      actions={
        <>
          <Badge tone={project.status === "completed" ? "green" : "brand"}>
            {project.status === "completed" ? "پایان‌یافته" : "در جریان"}
          </Badge>
          <Badge tone="teal">آستانهٔ کاپا {faNum(project.kappa_threshold.toFixed(2))}</Badge>
          {project.blind_mode ? <Badge tone="amber">حالت کور</Badge> : null}
        </>
      }
    >
      <div className="mb-6 flex flex-wrap gap-1 rounded-3xl border border-white/70 bg-white/70 p-1.5 backdrop-blur">
        {TABS.map((item) => (
          <button
            key={item.key}
            onClick={() => setTab(item.key)}
            className={`rounded-2xl px-4 py-2 text-xs font-bold transition sm:text-sm ${
              tab === item.key ? "bg-gradient-to-l from-brand-600 to-brand-500 text-white shadow" : "text-slate-500 hover:bg-slate-100"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === "overview" ? (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat label="کل داده" value={faNum(stats.items)} hint="آیتم‌های یکتا" />
            <Stat label="برچسب‌خورده" value={faNum(stats.annotated)} tone="mint" hint={percent(progress)} />
            <Stat label="باقی‌مانده" value={faNum(stats.remaining)} tone="amber" hint="در انتظار برچسب" />
            <Stat label="کل داوری‌ها" value={faNum(stats.annotations)} tone="slate" hint="با احتساب هم‌پوشانی" />
          </div>

          <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
            <Card>
              <SectionTitle title="پیشرفت برچسب‌زنی" hint={`${faNum(stats.annotated)} از ${faNum(stats.items)} آیتم`} />
              <Progress value={progress} tone="mint" className="h-3" />
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {stats.by_label.map((label) => (
                  <div key={label.id} className="rounded-2xl border border-slate-100 p-3">
                    <div className="mb-2 flex items-center justify-between text-xs">
                      <span className="flex items-center gap-2 font-bold text-slate-700">
                        <span className="size-2.5 rounded-full" style={{ backgroundColor: label.color }} />
                        {label.name}
                      </span>
                      <span className="text-slate-500">{faNum(label.count)}</span>
                    </div>
                    <Progress
                      value={stats.annotations ? (label.count / stats.annotations) * 100 : 0}
                      className="h-1.5"
                    />
                  </div>
                ))}
              </div>
            </Card>

            <Card>
              <SectionTitle title="پیشنهاد گام بعد" hint="بر پایهٔ کاپای آخرین فاز بسته‌شده" />
              {latestClosed?.advice ? (
                <div className="space-y-3">
                  <Badge tone={latestClosed.kappa && latestClosed.kappa >= project.kappa_threshold ? "green" : "amber"}>
                    {latestClosed.advice.label}
                  </Badge>
                  <p className="text-xs leading-6 text-slate-600">{latestClosed.advice.message}</p>
                  <div className="rounded-2xl bg-slate-50 p-3 text-[11px] text-slate-500">
                    پیشنهاد: فاز {latestClosed.advice.mode === "single" ? "تک‌برچسب‌زن" : "هم‌پوشان"} با{" "}
                    {faNum(latestClosed.advice.percent)}٪ داده
                  </div>
                  <Button variant="soft" className="w-full" onClick={() => setTab("phases")}>
                    ساخت فاز بعد
                  </Button>
                </div>
              ) : (
                <p className="text-xs leading-6 text-slate-400">
                  وقتی نخستین فاز هم‌پوشان کامل و بسته شود، نتیجهٔ کاپا و پیشنهاد گام بعد اینجا می‌آید.
                </p>
              )}
            </Card>
          </div>

          <div className="grid gap-5 xl:grid-cols-2">
            <Card>
              <SectionTitle title="برچسب‌زنان" hint={`${faNum(project.annotators.length)} عضو`} />
              {project.annotators.length === 0 ? (
                <p className="text-xs text-slate-400">هنوز عضوی اضافه نشده است.</p>
              ) : (
                <div className="space-y-2">
                  {stats.by_annotator.map((row) => (
                    <div key={row.id} className="flex items-center justify-between rounded-2xl border border-slate-100 px-3 py-2">
                      <span className="text-sm font-bold text-slate-700">{row.name}</span>
                      <span className="text-xs text-slate-500">{faNum(row.count)} داوری</span>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card>
              <SectionTitle title="فازها" hint="ترتیب اجرا و کاپا" />
              {stats.phases.length === 0 ? (
                <p className="text-xs text-slate-400">هنوز فازی ساخته نشده است.</p>
              ) : (
                <div className="space-y-2">
                  {stats.phases.map((phase) => (
                    <div key={phase.id} className="flex items-center justify-between rounded-2xl border border-slate-100 px-3 py-2">
                      <span className="flex items-center gap-2 text-xs font-bold text-slate-700">
                        فاز {faNum(phase.idx)}
                        <Badge tone={phase.mode === "overlap" ? "amber" : "brand"}>
                          {phase.mode === "overlap" ? "هم‌پوشان" : "تک‌نفره"}
                        </Badge>
                      </span>
                      <span className="flex items-center gap-2">
                        {phase.kappa !== null ? (
                          <span className={`chip ${kappaTone(phase.kappa)}`}>κ {faNum(phase.kappa.toFixed(2))}</span>
                        ) : (
                          <span className="text-[11px] text-slate-400">
                            {faNum(phase.completed)}/{faNum(phase.assignments)}
                          </span>
                        )}
                        <span className="text-[11px] text-slate-400">{phase.status === "closed" ? "بسته" : "باز"}</span>
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </div>
      ) : null}

      {tab === "phases" ? <PhasesTab project={project} reload={reload} /> : null}
      {tab === "labels" ? <LabelsTab project={project} reload={reload} /> : null}
      {tab === "guideline" ? <GuidelineTab project={project} reload={reload} /> : null}
      {tab === "team" ? <TeamTab project={project} reload={reload} /> : null}
      {tab === "export" ? <ExportTab project={project} /> : null}
    </Shell>
  );
}

function PhasesTab({ project, reload }: { project: ProjectDetail; reload: () => Promise<void> }) {
  const [mode, setMode] = useState<"overlap" | "single">("overlap");
  const [share, setShare] = useState(10);
  const [people, setPeople] = useState<number[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [lastClosed, setLastClosed] = useState<Phase | null>(null);

  useEffect(() => {
    const closed = project.stats.phases.filter((phase) => phase.status === "closed");
    setLastClosed(closed[closed.length - 1] ?? null);
  }, [project.stats.phases]);

  const phases = [...project.stats.phases].reverse();

  async function create() {
    setBusy(true);
    setMessage("");
    try {
      await api(`/api/projects/${project.id}/phases`, {
        method: "POST",
        body: JSON.stringify({ mode, percent: share, annotator_ids: people }),
      });
      await reload();
      setMessage("فاز ساخته شد و داده میان برچسب‌زنندگان پخش شد.");
    } catch (problem) {
      setMessage(problem instanceof Error ? problem.message : "ساخت فاز انجام نشد.");
    } finally {
      setBusy(false);
    }
  }

  async function close(phase: Phase) {
    if (!window.confirm(`فاز ${phase.idx} بسته شود و کاپا حساب شود؟`)) return;
    setBusy(true);
    try {
      const result = await api<Phase>(`/api/phases/${phase.id}/close`, { method: "POST" });
      await reload();
      setMessage(
        `کاپا: ${result.kappa === null ? "نامشخص" : result.kappa.toFixed(2)} — ${result.advice?.message ?? ""}`,
      );
    } catch (problem) {
      setMessage(problem instanceof Error ? problem.message : "بستن فاز انجام نشد.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(phase: Phase) {
    if (!window.confirm(`فاز ${phase.idx} حذف شود؟`)) return;
    try {
      await api(`/api/phases/${phase.id}`, { method: "DELETE" });
      await reload();
    } catch (problem) {
      setMessage(problem instanceof Error ? problem.message : "حذف انجام نشد.");
    }
  }

  return (
    <div className="grid gap-5 xl:grid-cols-[1.6fr_1fr]">
      <div className="space-y-5">
        {lastClosed?.kappa !== null && lastClosed?.kappa !== undefined ? (
          <Card className="border-brand-100 bg-gradient-to-bl from-brand-50/80 to-white">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-brand-700">
                  نتیجهٔ فاز {faNum(lastClosed.idx)} — {lastClosed.kappa_label}
                </p>
                <p className="mt-1 text-3xl font-black text-slate-900">κ = {faNum(lastClosed.kappa.toFixed(2))}</p>
              </div>
              <div className="max-w-md text-[11px] leading-6 text-slate-600">{lastClosed.proposal}</div>
            </div>
            {lastClosed.advice ? (
              <div className="mt-4 rounded-2xl bg-white/80 p-3 text-[11px] leading-6 text-slate-600">
                <b className="text-brand-700">پیشنهاد: </b>
                {lastClosed.advice.message}
              </div>
            ) : null}
            {lastClosed.guideline_changed ? (
              <p className="mt-2 text-[11px] text-emerald-700">راهنما پس از این فاز به‌روز شده است.</p>
            ) : (
              <p className="mt-2 text-[11px] text-amber-700">اگر کاپا پایین است، نخست راهنما را به‌روز کنید.</p>
            )}
          </Card>
        ) : null}

        {message ? <Notice tone="brand">{message}</Notice> : null}

        {phases.length === 0 ? (
          <Empty title="فازی ساخته نشده" hint="فاز نخست را با حالت هم‌پوشان و ۱۰٪ داده بسازید تا کاپا سنجیده شود." />
        ) : (
          phases.map((phase) => {
            const progress = phase.assignments ? (phase.completed / phase.assignments) * 100 : 0;
            return (
              <Card key={phase.id}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-black text-slate-900">فاز {faNum(phase.idx)}</h3>
                      <ModeBadge sourceMode={phase.mode} />
                      <Badge tone={phase.status === "closed" ? "slate" : "green"}>
                        {phase.status === "closed" ? "بسته‌شده" : "باز"}
                      </Badge>
                      {phase.kappa !== null ? (
                        <span className={`chip ${kappaTone(phase.kappa)}`}>کاپا {faNum(phase.kappa.toFixed(2))}</span>
                      ) : null}
                    </div>
                    <p className="mt-2 text-[11px] text-slate-400">
                      {faNum(phase.items)} آیتم · {faNum(phase.assignments)} کار · {percent(phase.percent)} داده · راهنمای نسخهٔ{" "}
                      {faNum(phase.guideline_version)} · {faDate(phase.created_at)}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    {phase.status === "open" ? (
                      <Button size="sm" onClick={() => void close(phase)} disabled={busy}>
                        بستن و محاسبهٔ کاپا
                      </Button>
                    ) : null}
                    {phase.completed === 0 ? (
                      <Button size="sm" variant="danger" onClick={() => void remove(phase)}>
                        حذف
                      </Button>
                    ) : null}
                  </div>
                </div>
                <Progress value={progress} className="mt-4" tone={phase.status === "closed" ? "brand" : "mint"} />
                <div className="mt-3 flex flex-wrap gap-3 text-[11px] text-slate-500">
                  {phase.annotators.map((person) => (
                    <span key={person.user_id} className="rounded-xl bg-slate-50 px-2 py-1">
                      {person.name}: {faNum(person.done)}/{faNum(person.total)}
                    </span>
                  ))}
                </div>
                {phase.proposal ? (
                  <p className="mt-3 rounded-2xl bg-slate-50 p-3 text-[11px] leading-6 text-slate-600">{phase.proposal}</p>
                ) : null}
              </Card>
            );
          })
        )}
      </div>

      <div className="space-y-5">
        <Card>
          <SectionTitle title="فاز تازه" hint="دادهٔ بدون برچسب به‌صورت تصادفی و متوازن پخش می‌شود." />
          <div className="space-y-4">
            <div>
              <span className="label">حالت فاز</span>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { key: "overlap", title: "هم‌پوشان", hint: "همه، همه را می‌زنند" },
                  { key: "single", title: "تک‌برچسب‌زن", hint: "هر آیتم یک نفر" },
                ].map((option) => (
                  <button
                    key={option.key}
                    type="button"
                    onClick={() => {
                      setMode(option.key as "overlap" | "single");
                      setShare(option.key === "overlap" ? 10 : 100);
                    }}
                    className={`rounded-2xl border px-3 py-3 text-right transition ${
                      mode === option.key ? "border-brand-300 bg-brand-50" : "border-slate-100 hover:border-slate-200"
                    }`}
                  >
                    <span className="block text-sm font-bold text-slate-800">{option.title}</span>
                    <span className="mt-0.5 block text-[11px] text-slate-400">{option.hint}</span>
                  </button>
                ))}
              </div>
            </div>
            <Field label="درصد دادهٔ این فاز" hint="نسبت به کل آیتم‌های پروژه">
              <Input type="number" min={1} max={100} value={share} onChange={(event) => setShare(Number(event.target.value))} />
            </Field>
            <div>
              <span className="label">برچسب‌زنندگان</span>
              <div className="space-y-2">
                {project.annotators.length === 0 ? (
                  <Notice tone="amber">نخست از تب «برچسب‌زنان» عضو اضافه کنید.</Notice>
                ) : (
                  project.annotators.map((person) => {
                    const active = people.includes(person.id);
                    return (
                      <button
                        key={person.id}
                        type="button"
                        onClick={() => setPeople((rows) => (active ? rows.filter((id) => id !== person.id) : [...rows, person.id]))}
                        className={`flex w-full items-center justify-between rounded-2xl border px-3 py-2 text-sm transition ${
                          active ? "border-brand-200 bg-brand-50 text-brand-700" : "border-slate-100 text-slate-600"
                        }`}
                      >
                        <span className="font-bold">{person.name}</span>
                        <span className="text-[11px]" dir="ltr">@{person.username}</span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
            <Button className="w-full" onClick={() => void create()} disabled={busy || people.length < (mode === "overlap" ? 2 : 1)}>
              {busy ? "در حال ساخت…" : "ساخت فاز و توزیع داده"}
            </Button>
            <p className="text-[11px] leading-6 text-slate-400">
              کاپا در پایان فاز از آیتم‌های مشترک محاسبه می‌شود. برای دو نفر کاپای کوهن و برای بیش از دو نفر کاپای فلایس
              به کار می‌رود.
            </p>
          </div>
        </Card>

        <Card>
          <SectionTitle title="قواعد پخش داده" />
          <ul className="space-y-2 text-[11px] leading-6 text-slate-500">
            <li>• آیتم‌ها پیش از توزیع تصادفی می‌شوند تا ترتیب، سوگیری نسازد.</li>
            <li>• از هر منبع به‌نسبت در صف هر برچسب‌زن می‌آید.</li>
            <li>• آیتم برچسب‌خورده در فاز بعد دوباره پخش نمی‌شود.</li>
            <li>• در حالت کور، نام منبع و تاریخ به برچسب‌زن نشان داده نمی‌شود.</li>
          </ul>
        </Card>
      </div>
    </div>
  );
}

function ModeBadge({ sourceMode }: { sourceMode: string }) {
  return (
    <Badge tone={sourceMode === "overlap" ? "amber" : "brand"}>
      {sourceMode === "overlap" ? "هم‌پوشان" : "تک‌برچسب‌زن"}
    </Badge>
  );
}
