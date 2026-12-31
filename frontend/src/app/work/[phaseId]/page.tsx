"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { Brand } from "@/components/Shell";
import { Markdown } from "@/components/Markdown";
import { Badge, Button, Card, Notice, Progress, Spinner, Textarea } from "@/components/ui";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import type { Label, NextPayload, ProjectDetail } from "@/lib/types";

function splitHeadline(text: string): [string, string] {
  for (let index = 0; index < text.length; index += 1) {
    if (text[index] !== "/") continue;
    if (/\d/.test(text[index - 1] ?? "") && /\d/.test(text[index + 1] ?? "")) continue;
    return [text.slice(0, index).trim(), text.slice(index + 1).trim()];
  }
  return [text, ""];
}

export default function LabelingPage() {
  const params = useParams<{ phaseId: string }>();
  const phaseId = Number(params.phaseId);
  const { t, n, pct, locale } = useI18n();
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
      setError(problem instanceof Error ? problem.message : t("session.nextFailed"));
      setStatus("error");
    }
  }, [phaseId, t]);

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
            duration_ms: data.phase_mode === "review" ? 0 : Date.now() - startedAt.current,
          }),
        });
        setLastAssignment(data.assignment_id);
        setFlash(t("session.labeled", { label: label.name }));
        await load();
      } catch (problem) {
        setError(problem instanceof Error ? problem.message : t("session.saveFailed"));
        setStatus("ready");
      }
    },
    [data, load, note, status, t],
  );

  const undo = useCallback(async () => {
    if (!lastAssignment) return;
    try {
      await api(`/api/annotations/${lastAssignment}`, { method: "DELETE" });
      setLastAssignment(null);
      await load();
      setFlash(t("session.undone"));
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : t("session.undoFailed"));
    }
  }, [lastAssignment, load, t]);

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
      setGuide({
        content: project.guideline?.content ?? t("work.guidelineMissing"),
        version: project.guideline?.version ?? 0,
      });
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : t("session.guidelineFailed"));
    }
  }

  if (status === "loading" && !data) {
    return (
      <div className="grid min-h-screen place-items-center px-4">
        <Card className="w-full max-w-lg">
          <Spinner label={t("session.preparing")} />
        </Card>
      </div>
    );
  }

  if (status === "error") {
    return (
      <div className="grid min-h-screen place-items-center px-4">
        <Card className="w-full max-w-lg">
          <Notice tone="rose">{error}</Notice>
          <Link href="/work" className="mt-4 block">
            <Button variant="outline" className="w-full">{t("session.backToWork")}</Button>
          </Link>
        </Card>
      </div>
    );
  }

  const progress = data ? (data.progress.total ? (data.progress.done / data.progress.total) * 100 : 0) : 0;
  const [headline, inlineLead] = splitHeadline(data?.item?.text ?? "");

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-3xl flex-col px-4 py-5">
      <header className="mb-4 flex items-center justify-between gap-2">
        <Brand compact />
        <div className="flex items-center gap-2">
          {data?.blind ? <Badge tone="amber">{t("session.blind")}</Badge> : null}
          <Badge tone="brand">{t("phase.label", { n: n(data?.phase_label ?? data?.phase_idx ?? 0) })}</Badge>
          <Link href="/work" className="rounded-xl bg-white px-3 py-2 text-xs font-bold text-slate-500 shadow-sm">
            {t("session.exit")}
          </Link>
        </div>
      </header>

      <div className="mb-4">
        <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-500">
          <span>
            {t("session.progressLine", {
              project: data?.project_name ?? "",
              done: n(data?.progress.done ?? 0),
              total: n(data?.progress.total ?? 0),
            })}
          </span>
          <span className="font-bold">{pct(progress)}</span>
        </div>
        <Progress value={progress} tone="mint" />
      </div>

      {data?.done ? (
        <Card className="mt-6 text-center">
          <p className="text-4xl">🎉</p>
          <h1 className="mt-3 text-xl font-black text-slate-900">{t("session.doneTitle")}</h1>
          <p className="mt-2 text-sm leading-7 text-slate-500">{data.reason ?? t("session.doneHint")}</p>
          <div className="mt-6 grid grid-cols-3 gap-3 text-center">
            <div className="rounded-2xl bg-slate-50 p-3">
              <p className="text-xs text-slate-400">{t("session.total")}</p>
              <p className="mt-1 text-lg font-black">{n(data.progress.total)}</p>
            </div>
            <div className="rounded-2xl bg-emerald-50 p-3">
              <p className="text-xs text-emerald-600">{t("session.completed")}</p>
              <p className="mt-1 text-lg font-black text-emerald-700">{n(data.progress.done)}</p>
            </div>
            <div className="rounded-2xl bg-slate-50 p-3">
              <p className="text-xs text-slate-400">{t("session.remaining")}</p>
              <p className="mt-1 text-lg font-black">{n(data.progress.remaining)}</p>
            </div>
          </div>
          <Link href="/work" className="mt-6 block">
            <Button size="lg" className="w-full">{t("session.backToList")}</Button>
          </Link>
        </Card>
      ) : (
        <>
          <Card className="flex-1">
            <div className="mb-3 flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-400">
                {t("session.guidelineVersion", { n: n(data?.guideline_version ?? 1) })}
              </span>
              <button onClick={() => void openGuideline()} className="text-[11px] font-bold text-brand-600 hover:underline">
                {t("session.readGuideline")}
              </button>
            </div>
            <h1 className="text-xl font-black leading-[1.9] text-slate-900 sm:text-2xl sm:leading-[1.9]">
              {headline}
            </h1>
            {inlineLead ? (
              <p className="mt-3 text-base font-normal leading-8 text-slate-500 sm:text-lg">{inlineLead}</p>
            ) : null}
            {data?.item?.lead ? (
              <p className="mt-4 rounded-2xl bg-slate-50 p-3 text-xs leading-7 text-slate-500">{data.item.lead}</p>
            ) : null}

            {data?.phase_mode === "review" && data.review ? (
              <div className="mt-5">
                <div className="grid gap-2.5 sm:grid-cols-3">
                  {data.review.votes.map((vote) => (
                    <div key={vote.user_id} className="rounded-2xl border border-slate-100 bg-slate-50 p-3">
                      <span className="block text-[11px] text-slate-400">{vote.name}</span>
                      <span className={`mt-1 block text-sm ${vote.label ? "font-black text-slate-800" : "font-normal text-slate-400"}`}>
                        {vote.label || t("review.empty")}
                      </span>
                    </div>
                  ))}
                </div>
                <div className={`mt-2.5 grid gap-2.5 ${data.review.suggestion ? "sm:grid-cols-2" : ""}`}>
                  {data.review.suggestion ? (
                    <div className="rounded-2xl border border-brand-100 bg-brand-50 p-3">
                      <span className="block text-[11px] text-slate-500">{t("review.suggestion")}</span>
                      <span className="mt-1 block text-sm font-black text-slate-800">
                        {data.review.suggestion}
                      </span>
                    </div>
                  ) : null}
                  <div className="rounded-2xl border border-emerald-100 bg-emerald-50 p-3">
                    <span className="block text-[11px] text-slate-500">{t("review.final")}</span>
                    <span className={`mt-1 block text-sm ${data.review.final ? "font-black text-slate-800" : "text-slate-400"}`}>
                      {data.review.final || t("review.empty")}
                    </span>
                  </div>
                </div>
              </div>
            ) : null}

            <div className="mt-6 grid gap-2.5 sm:grid-cols-2">
              {data?.labels.map((label, index) => (
                <button
                  key={label.id}
                  onClick={() => void submit(label)}
                  disabled={status === "saving"}
                  className="group flex items-center justify-between gap-3 rounded-2xl border-2 bg-white px-4 py-4 text-start transition hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.99] disabled:opacity-60 sm:py-5"
                  style={{ borderColor: `${label.color}55` }}
                >
                  <span className="flex items-center gap-3">
                    <span
                      className="grid size-9 shrink-0 place-items-center rounded-xl text-xs font-black text-white"
                      style={{ backgroundColor: label.color }}
                    >
                      {n(label.shortcut || index + 1)}
                    </span>
                    <span>
                      <span className="block text-sm font-black text-slate-800">{label.name}</span>
                      {label.description ? (
                        <span className="mt-0.5 block text-[10px] leading-5 text-slate-400">{label.description}</span>
                      ) : null}
                    </span>
                  </span>
                  <span className="text-slate-300 transition group-hover:text-slate-500">{locale === "fa" ? "‹" : "›"}</span>
                </button>
              ))}
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
              <button
                onClick={() => setShowNote((value) => !value)}
                className="text-[11px] font-bold text-slate-500 hover:text-brand-600"
              >
                {showNote ? t("session.closeNote") : t("session.addNote")}
              </button>
              <div className="flex items-center gap-2">
                {lastAssignment ? (
                  <Button size="sm" variant="ghost" onClick={() => void undo()}>
                    {t("session.undo")}
                  </Button>
                ) : null}
              </div>
            </div>
            {showNote ? (
              <Textarea
                value={note}
                onChange={(event) => setNote(event.target.value)}
                className="mt-2 min-h-20 text-xs"
                placeholder={t("session.notePlaceholder")}
              />
            ) : null}
          </Card>

          <div className="mt-3 flex min-h-8 items-center justify-between text-[11px] text-slate-400">
            <span>{flash || t("session.hintKeys")}</span>
            <span className="hidden sm:block">{t("session.hintMore")}</span>
          </div>

          {error ? <div className="mt-2"><Notice tone="rose">{error}</Notice></div> : null}
        </>
      )}

      {guide ? (
        <div className="fixed inset-0 z-40 grid place-items-end bg-slate-900/30 p-4 backdrop-blur-sm sm:place-items-center">
          <Card className="max-h-[80vh] w-full max-w-lg overflow-y-auto">
            <div className="mb-3 flex items-center justify-between gap-2">
              <p className="text-sm font-black">{t("session.guidelineTitle", { n: n(guide.version) })}</p>
              <Button size="sm" variant="ghost" onClick={() => setGuide(null)}>{t("common.close")}</Button>
            </div>
            <Markdown content={guide.content} />
          </Card>
        </div>
      ) : null}
    </div>
  );
}
