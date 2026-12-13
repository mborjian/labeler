"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { Brand } from "@/components/Shell";
import { Badge, Button, Card, Notice, Progress, Spinner, Textarea } from "@/components/ui";
import { api } from "@/lib/api";
import { faNum, percent } from "@/lib/format";
import type { Label, NextPayload, ProjectDetail } from "@/lib/types";

export default function LabelingPage() {
  const params = useParams<{ phaseId: string }>();
  const phaseId = Number(params.phaseId);
  const [data, setData] = useState<NextPayload | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "saving" | "error">("loading");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [showNote, setShowNote] = useState(false);
  const [lastAssignment, setLastAssignment] = useState<number | null>(null);
  const [guide, setGuide] = useState<{ content: string; version: number } | null>(null);
  const [flash, setFlash] = useState("");
  const startedAt = useRef(0);

  const load = useCallback(async () => {
    setStatus("loading");
    try {
      const next = await api<NextPayload>(`/api/phases/${phaseId}/next`);
      setData(next);
      setStatus("ready");
      setNote("");
      setShowNote(false);
      startedAt.current = Date.now();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "آیتم بعدی نیامد.");
      setStatus("error");
    }
  }, [phaseId]);

  useEffect(() => {
    void load();
  }, [load]);

  const submit = useCallback(
    async (label: Label) => {
      if (!data || data.done || status !== "ready" || !data.assignment_id) return;
      setStatus("saving");
      setFlash("");
      try {
        await api("/api/annotations", {
          method: "POST",
          body: JSON.stringify({
            assignment_id: data.assignment_id,
            label_id: label.id,
            note,
            duration_ms: Date.now() - startedAt.current,
          }),
        });
        setLastAssignment(data.assignment_id);
        setFlash(`«${label.name}» ثبت شد`);
        await load();
      } catch (problem) {
        setError(problem instanceof Error ? problem.message : "ثبت برچسب انجام نشد.");
        setStatus("ready");
      }
    },
    [data, load, note, status],
  );

  const undo = useCallback(async () => {
    if (!lastAssignment) return;
    try {
      await api(`/api/annotations/${lastAssignment}`, { method: "DELETE" });
      setLastAssignment(null);
      await load();
      setFlash("آخرین برچسب برگشت.");
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "برگشت انجام نشد.");
    }
  }, [lastAssignment, load]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLInputElement) return;
      if (!data || data.done) return;
      if (event.key === "Backspace") {
        event.preventDefault();
        void undo();
        return;
      }
      if (event.key.toLowerCase() === "n") {
        setShowNote((value) => !value);
        return;
      }
      const index = Number(event.key);
      const label = data.labels.find((row) => row.shortcut === String(index)) ?? data.labels[index - 1];
      if (label) {
        event.preventDefault();
        void submit(label);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [data, submit, undo]);

  async function openGuideline() {
    if (!data) return;
    try {
      const project = await api<ProjectDetail>(`/api/projects/${data.project_id}`);
      setGuide({ content: project.guideline?.content ?? "راهنمایی ثبت نشده است.",
        version: project.guideline?.version ?? 0 });
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "راهنما نیامد.");
    }
  }

  if (status === "loading" && !data) {
    return (
      <div className="grid min-h-screen place-items-center px-4">
        <Card className="w-full max-w-lg"><Spinner label="آماده‌سازی صف…" /></Card>
      </div>
    );
  }

  if (status === "error") {
    return (
      <div className="grid min-h-screen place-items-center px-4">
        <Card className="w-full max-w-lg">
          <Notice tone="rose">{error}</Notice>
          <Link href="/work" className="mt-4 block">
            <Button variant="outline" className="w-full">بازگشت به کارهای من</Button>
          </Link>
        </Card>
      </div>
    );
  }

  const progress = data ? (data.progress.total ? (data.progress.done / data.progress.total) * 100 : 0) : 0;

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-3xl flex-col px-4 py-5">
      <header className="mb-4 flex items-center justify-between">
        <Brand compact />
        <div className="flex items-center gap-2">
          {data?.blind ? <Badge tone="amber">حالت کور</Badge> : null}
          <Badge tone="brand">فاز {faNum(data?.phase_idx ?? 0)}</Badge>
          <Link href="/work" className="rounded-xl bg-white px-3 py-2 text-xs font-bold text-slate-500 shadow-sm">
            خروج
          </Link>
        </div>
      </header>

      <div className="mb-4">
        <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-500">
          <span>
            {data?.project_name} — {faNum(data?.progress.done ?? 0)} از {faNum(data?.progress.total ?? 0)}
          </span>
          <span className="font-bold">{percent(progress)}</span>
        </div>
        <Progress value={progress} tone="mint" />
      </div>

      {data?.done ? (
        <Card className="mt-6 text-center">
          <p className="text-4xl">🎉</p>
          <h1 className="mt-3 text-xl font-black text-slate-900">کار این فاز تمام شد</h1>
          <p className="mt-2 text-sm leading-7 text-slate-500">
            {data.reason ?? "همهٔ آیتم‌های شما برچسب خوردند."}
          </p>
          <div className="mt-6 grid grid-cols-3 gap-3 text-center">
            <div className="rounded-2xl bg-slate-50 p-3">
              <p className="text-xs text-slate-400">کل</p>
              <p className="mt-1 text-lg font-black">{faNum(data.progress.total)}</p>
            </div>
            <div className="rounded-2xl bg-emerald-50 p-3">
              <p className="text-xs text-emerald-600">انجام‌شده</p>
              <p className="mt-1 text-lg font-black text-emerald-700">{faNum(data.progress.done)}</p>
            </div>
            <div className="rounded-2xl bg-slate-50 p-3">
              <p className="text-xs text-slate-400">باقی‌مانده</p>
              <p className="mt-1 text-lg font-black">{faNum(data.progress.remaining)}</p>
            </div>
          </div>
          <Link href="/work" className="mt-6 block">
            <Button size="lg" className="w-full">بازگشت به فهرست کارها</Button>
          </Link>
        </Card>
      ) : (
        <>
          <Card className="flex-1">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-[11px] text-slate-400">راهنمای نسخهٔ {faNum(data?.guideline_version ?? 1)}</span>
              <button onClick={() => void openGuideline()} className="text-[11px] font-bold text-brand-600 hover:underline">
                مطالعهٔ راهنما
              </button>
            </div>
            <h1 className="text-xl font-black leading-[1.9] text-slate-900 sm:text-2xl sm:leading-[1.9]">
              {data?.item?.text}
            </h1>
            {data?.item?.lead ? (
              <p className="mt-4 rounded-2xl bg-slate-50 p-3 text-xs leading-7 text-slate-500">{data.item.lead}</p>
            ) : null}

            <div className="mt-6 grid gap-2.5 sm:grid-cols-2">
              {data?.labels.map((label, index) => (
                <button
                  key={label.id}
                  onClick={() => void submit(label)}
                  disabled={status === "saving"}
                  className="group flex items-center justify-between gap-3 rounded-2xl border-2 bg-white px-4 py-4 text-right transition hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.99] disabled:opacity-60 sm:py-5"
                  style={{ borderColor: `${label.color}55` }}
                >
                  <span className="flex items-center gap-3">
                    <span
                      className="grid size-9 shrink-0 place-items-center rounded-xl text-xs font-black text-white"
                      style={{ backgroundColor: label.color }}
                    >
                      {faNum(label.shortcut || index + 1)}
                    </span>
                    <span>
                      <span className="block text-sm font-black text-slate-800">{label.name}</span>
                      {label.description ? (
                        <span className="mt-0.5 block text-[10px] leading-5 text-slate-400">{label.description}</span>
                      ) : null}
                    </span>
                  </span>
                  <span className="text-slate-300 transition group-hover:text-slate-500">‹</span>
                </button>
              ))}
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
              <button
                onClick={() => setShowNote((value) => !value)}
                className="text-[11px] font-bold text-slate-500 hover:text-brand-600"
              >
                {showNote ? "بستن یادداشت" : "افزودن یادداشت"}
              </button>
              <div className="flex items-center gap-2">
                {lastAssignment ? (
                  <Button size="sm" variant="ghost" onClick={() => void undo()}>
                    برگشت (Backspace)
                  </Button>
                ) : null}
              </div>
            </div>
            {showNote ? (
              <Textarea
                value={note}
                onChange={(event) => setNote(event.target.value)}
                className="mt-2 min-h-20 text-xs"
                placeholder="اگر مورد مرزی است، یک خط توضیح بدهید."
              />
            ) : null}
          </Card>

          <div className="mt-3 flex min-h-8 items-center justify-between text-[11px] text-slate-400">
            <span>{flash || "با کلیدهای ۱ تا ۹ سریع برچسب بزنید."}</span>
            <span className="hidden sm:block">N یادداشت · Backspace برگشت</span>
          </div>

          {error ? <div className="mt-2"><Notice tone="rose">{error}</Notice></div> : null}
        </>
      )}

      {guide ? (
        <div className="fixed inset-0 z-40 grid place-items-end bg-slate-900/30 p-4 backdrop-blur-sm sm:place-items-center">
          <Card className="max-h-[80vh] w-full max-w-lg overflow-y-auto">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-sm font-black">راهنمای برچسب‌زنی — نسخهٔ {faNum(guide.version)}</p>
              <Button size="sm" variant="ghost" onClick={() => setGuide(null)}>بستن</Button>
            </div>
            <p className="whitespace-pre-wrap text-xs leading-7 text-slate-600">{guide.content}</p>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
