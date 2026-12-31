"use client";

import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { ExportTab, GuidelineTab, LabelsTab, TeamTab } from "@/components/ProjectSettings";
import { Shell } from "@/components/Shell";
import { Badge, Button, Card, Empty, Field, Input, Notice, Progress, SectionTitle, Select, Spinner, Stat } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { kappaTone } from "@/lib/format";
import type { Phase, ProjectDetail } from "@/lib/types";

type Tab = "overview" | "phases" | "labels" | "guideline" | "team" | "export";

const TAB_KEYS: { key: Tab; label: "tabs.overview" | "tabs.phases" | "tabs.labels" | "tabs.guideline" | "tabs.team" | "tabs.export" }[] = [
  { key: "overview", label: "tabs.overview" },
  { key: "phases", label: "tabs.phases" },
  { key: "labels", label: "tabs.labels" },
  { key: "guideline", label: "tabs.guideline" },
  { key: "team", label: "tabs.team" },
  { key: "export", label: "tabs.export" },
];

export default function ProjectPage() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const { user } = useAuth();
  const { t, n, pct, date } = useI18n();
  const readOnly = user?.role === "observer";
  const [project, setProject] = useState<ProjectDetail | null>(null);
  const [tab, setTab] = useState<Tab>("overview");
  const [error, setError] = useState("");

  const reload = useCallback(async () => {
    try {
      setProject(await api<ProjectDetail>(`/api/projects/${id}`));
      setError("");
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : t("project.loadFailed"));
    }
  }, [id, t]);

  useEffect(() => {
    void reload();
  }, [reload]);

  if (!project) {
    return (
      <Shell title={t("project.fallbackTitle")}>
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
      subtitle={project.description || undefined}
      actions={
        <>
          <Badge tone={project.status === "completed" ? "green" : "brand"}>
            {project.status === "completed" ? t("status.completed") : t("status.running")}
          </Badge>
          <Badge tone="teal">{t("project.kappaThresholdBadge", { n: project.kappa_threshold.toFixed(2) })}</Badge>
          {project.blind_mode ? <Badge tone="amber">{t("project.blindBadge")}</Badge> : null}
          {readOnly ? <Badge tone="slate">{t("project.readOnlyBadge")}</Badge> : null}
        </>
      }
    >
      <div className="mb-6 flex flex-wrap gap-1 rounded-3xl border border-white/70 bg-white/70 p-1.5 backdrop-blur">
        {TAB_KEYS.map((item) => (
          <button
            key={item.key}
            onClick={() => setTab(item.key)}
            className={`rounded-2xl px-4 py-2 text-xs font-bold transition sm:text-sm ${
              tab === item.key ? "bg-gradient-to-l from-brand-600 to-brand-500 text-white shadow" : "text-slate-500 hover:bg-slate-100"
            }`}
          >
            {t(item.label)}
          </button>
        ))}
      </div>

      {tab === "overview" ? (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat label={t("project.statItems")} value={n(stats.items)} hint={t("project.statItemsHint")} />
            <Stat label={t("project.statLabeled")} value={n(stats.annotated)} tone="mint" hint={pct(progress)} />
            <Stat label={t("project.statRemaining")} value={n(stats.remaining)} tone="amber" hint={t("project.statRemainingHint")} />
            <Stat label={t("project.statVotes")} value={n(stats.annotations)} tone="slate" hint={t("project.statVotesHint")} />
          </div>

          <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
            <Card>
              <SectionTitle
                title={t("project.progressTitle")}
                hint={t("project.progressHint", { done: n(stats.annotated), total: n(stats.items) })}
              />
              <Progress value={progress} tone="mint" className="h-3" />
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {stats.by_label.map((label) => (
                  <div key={label.id} className="rounded-2xl border border-slate-100 p-3">
                    <div className="mb-2 flex items-center justify-between text-xs">
                      <span className="flex items-center gap-2 font-bold text-slate-700">
                        <span className="size-2.5 rounded-full" style={{ backgroundColor: label.color }} />
                        {label.name}
                      </span>
                      <span className="text-slate-500">{n(label.count)}</span>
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
              <SectionTitle title={t("project.nextStepTitle")} hint={t("project.nextStepHint")} />
              {latestClosed?.advice ? (
                <div className="space-y-3">
                  <Badge tone={latestClosed.kappa && latestClosed.kappa >= project.kappa_threshold ? "green" : "amber"}>
                    {latestClosed.advice.label}
                  </Badge>
                  <p className="text-xs leading-6 text-slate-600">{latestClosed.advice.message}</p>
                  <div className="rounded-2xl bg-slate-50 p-3 text-[11px] text-slate-500">
                    {t("project.advicePhase", {
                      mode: latestClosed.advice.mode === "single" ? t("mode.single") : t("mode.overlap"),
                      percent: pct(latestClosed.advice.percent),
                    })}
                  </div>
                  <Button variant="soft" className="w-full" onClick={() => setTab("phases")}>
                    {t("project.makeNextPhase")}
                  </Button>
                </div>
              ) : (
                <p className="text-xs leading-6 text-slate-400">{t("project.nextStepEmpty")}</p>
              )}
            </Card>
          </div>

          <div className="grid gap-5 xl:grid-cols-2">
            <Card>
              <SectionTitle title={t("project.teamTitle")} hint={t("project.teamCount", { n: n(project.annotators.length) })} />
              {project.annotators.length === 0 ? (
                <p className="text-xs text-slate-400">{t("project.teamEmpty")}</p>
              ) : (
                <div className="space-y-2">
                  {stats.by_annotator.map((row) => (
                    <div key={row.id} className="flex items-center justify-between rounded-2xl border border-slate-100 px-3 py-2">
                      <span className="text-sm font-bold text-slate-700">{row.name}</span>
                      <span className="text-xs text-slate-500">{t("project.voteCount", { n: n(row.count) })}</span>
                    </div>
                  ))}
                </div>
              )}
              {project.observers.length > 0 ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  {project.observers.map((person) => (
                    <Badge key={person.id} tone="teal">{t("role.observer")}: {person.name}</Badge>
                  ))}
                </div>
              ) : null}
            </Card>

            <Card>
              <SectionTitle title={t("project.phasesTitle")} hint={t("project.phasesHint")} />
              {stats.phases.length === 0 ? (
                <p className="text-xs text-slate-400">{t("project.phasesEmpty")}</p>
              ) : (
                <div className="space-y-2">
                  {stats.phases.map((phase) => (
                    <div key={phase.id} className="flex items-center justify-between rounded-2xl border border-slate-100 px-3 py-2">
                      <span className="flex items-center gap-2 text-xs font-bold text-slate-700">
                        {t("phase.label", { n: n(phase.label) })}
                        <Badge tone={phase.mode === "overlap" ? "amber" : phase.mode === "review" ? "teal" : "brand"}>
                          {phase.mode === "overlap" ? t("mode.overlap") : phase.mode === "review" ? t("mode.review") : t("mode.singleShort")}
                        </Badge>
                      </span>
                      <span className="flex items-center gap-2">
                        {phase.kappa !== null ? (
                          <span className={`chip ${kappaTone(phase.kappa)}`}>κ {n(phase.kappa.toFixed(2))}</span>
                        ) : (
                          <span className="text-[11px] text-slate-400">
                            {n(phase.completed)}/{n(phase.assignments)}
                          </span>
                        )}
                        <span className="text-[11px] text-slate-400">
                          {phase.status === "closed" ? t("status.closedShort") : t("status.openShort")}
                        </span>
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </div>
      ) : null}

      {tab === "phases" ? <PhasesTab project={project} reload={reload} readOnly={readOnly} /> : null}
      {tab === "labels" ? <LabelsTab project={project} reload={reload} readOnly={readOnly} /> : null}
      {tab === "guideline" ? <GuidelineTab project={project} reload={reload} readOnly={readOnly} /> : null}
      {tab === "team" ? <TeamTab project={project} reload={reload} readOnly={readOnly} /> : null}
      {tab === "export" ? <ExportTab project={project} /> : null}
    </Shell>
  );
}

function PhasesTab({
  project,
  reload,
  readOnly = false,
}: {
  project: ProjectDetail;
  reload: () => Promise<void>;
  readOnly?: boolean;
}) {
  const { t, n, pct, date } = useI18n();
  const [mode, setMode] = useState<"overlap" | "single" | "review">("overlap");
  const [share, setShare] = useState(10);
  const [people, setPeople] = useState<number[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [lastClosed, setLastClosed] = useState<Phase | null>(null);
  const [removing, setRemoving] = useState<{ phase: Phase; person: Phase["annotators"][number] } | null>(null);
  const [transferTo, setTransferTo] = useState("");
  const [addingTo, setAddingTo] = useState<number | null>(null);
  const [halfParent, setHalfParent] = useState(0);
  const [halfCondition, setHalfCondition] = useState<"disagreement" | "all">("disagreement");
  const [halfPeople, setHalfPeople] = useState<number[]>([]);

  useEffect(() => {
    const closed = project.stats.phases.filter((phase) => phase.status === "closed");
    setLastClosed(closed[closed.length - 1] ?? null);
  }, [project.stats.phases]);

  const phases = [...project.stats.phases].reverse();
  const closedPhases = project.stats.phases.filter((phase) => phase.status === "closed");
  const halfSource = halfParent || closedPhases[0]?.id || 0;

  async function create() {
    setBusy(true);
    setMessage("");
    try {
      await api(`/api/projects/${project.id}/phases`, {
        method: "POST",
        body: JSON.stringify({ mode, percent: share, annotator_ids: people }),
      });
      await reload();
      setMessage(t("phases.created"));
    } catch (problem) {
      setMessage(problem instanceof Error ? problem.message : t("phases.createFailed"));
    } finally {
      setBusy(false);
    }
  }

  async function createHalf() {
    setBusy(true);
    setMessage("");
    try {
      await api(`/api/projects/${project.id}/phases`, {
        method: "POST",
        body: JSON.stringify({
          parent_phase_id: halfSource,
          condition: halfCondition,
          annotator_ids: halfPeople,
          mode: halfPeople.length > 1 ? "overlap" : "single",
          percent: 100,
        }),
      });
      await reload();
      setHalfPeople([]);
      setMessage(t("phases.halfCreated"));
    } catch (problem) {
      setMessage(problem instanceof Error ? problem.message : t("phases.halfFailed"));
    } finally {
      setBusy(false);
    }
  }

  async function close(phase: Phase) {
    if (!window.confirm(t("phases.confirmClose", { n: n(phase.label) }))) return;
    setBusy(true);
    try {
      const result = await api<Phase>(`/api/phases/${phase.id}/close`, { method: "POST" });
      await reload();
      setMessage(
        t("phases.kappaResult", {
          value: result.kappa === null ? t("phases.unknown") : n(result.kappa.toFixed(2)),
          message: result.advice?.message ?? "",
        }),
      );
    } catch (problem) {
      setMessage(problem instanceof Error ? problem.message : t("phases.closeFailed"));
    } finally {
      setBusy(false);
    }
  }

  async function remove(phase: Phase) {
    if (!window.confirm(t("phases.confirmDelete", { n: n(phase.label) }))) return;
    try {
      await api(`/api/phases/${phase.id}`, { method: "DELETE" });
      await reload();
    } catch (problem) {
      setMessage(problem instanceof Error ? problem.message : t("phases.deleteFailed"));
    }
  }

  async function addAnnotator(phase: Phase, userId: number) {
    try {
      await api(`/api/phases/${phase.id}/annotators`, {
        method: "POST",
        body: JSON.stringify({ user_id: userId }),
      });
      await reload();
      setAddingTo(null);
      setMessage(t("phases.annotatorAdded"));
    } catch (problem) {
      setMessage(problem instanceof Error ? problem.message : t("phases.annotatorAddFailed"));
    }
  }

  async function removeAnnotator(phase: Phase, person: Phase["annotators"][number], strategy: "delete" | "transfer") {
    const query = new URLSearchParams({ strategy });
    if (strategy === "transfer") query.set("transfer_to", transferTo);
    try {
      await api(`/api/phases/${phase.id}/annotators/${person.user_id}?${query.toString()}`, { method: "DELETE" });
      await reload();
      setRemoving(null);
      setTransferTo("");
      setMessage(t("phases.annotatorRemoved"));
    } catch (problem) {
      setMessage(problem instanceof Error ? problem.message : t("phases.annotatorRemoveFailed"));
    }
  }

  function startRemove(phase: Phase, person: Phase["annotators"][number]) {
    if (person.done === 0) {
      if (!window.confirm(t("phases.confirmRemoveAnnotator", { name: person.name, n: n(phase.label) }))) return;
      void removeAnnotator(phase, person, "delete");
      return;
    }
    setTransferTo("");
    setRemoving({ phase, person });
  }

  return (
    <div className="grid gap-5 xl:grid-cols-[1.6fr_1fr]">
      <div className="space-y-5">
        {lastClosed?.kappa !== null && lastClosed?.kappa !== undefined ? (
          <Card className="border-brand-100 bg-gradient-to-bl from-brand-50/80 to-white">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-brand-700">
                  {t("phases.resultTitle", { n: n(lastClosed.label), label: lastClosed.kappa_label })}
                </p>
                <p className="mt-1 text-3xl font-black text-slate-900">κ = {n(lastClosed.kappa.toFixed(2))}</p>
              </div>
              <div className="max-w-md text-[11px] leading-6 text-slate-600">{lastClosed.proposal}</div>
            </div>
            {lastClosed.advice ? (
              <div className="mt-4 rounded-2xl bg-white/80 p-3 text-[11px] leading-6 text-slate-600">
                <b className="text-brand-700">{t("phases.suggestion")}</b>
                {lastClosed.advice.message}
              </div>
            ) : null}
            {lastClosed.guideline_changed ? (
              <p className="mt-2 text-[11px] text-emerald-700">{t("phases.guidelineUpdated")}</p>
            ) : (
              <p className="mt-2 text-[11px] text-amber-700">{t("phases.guidelineTip")}</p>
            )}
          </Card>
        ) : null}

        {message ? <Notice tone="brand">{message}</Notice> : null}

        {phases.length === 0 ? (
          <Empty title={t("phases.emptyTitle")} hint={t("phases.emptyHint")} />
        ) : (
          phases.map((phase) => {
            const progress = phase.assignments ? (phase.completed / phase.assignments) * 100 : 0;
            return (
              <Card key={phase.id}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-black text-slate-900">{t("phase.label", { n: n(phase.label) })}</h3>
                      <ModeBadge mode={phase.mode} />
                      {phase.parent_phase_id ? <Badge tone="teal">{t("phases.halfBadge")}</Badge> : null}
                      <Badge tone={phase.status === "closed" ? "slate" : "green"}>
                        {phase.status === "closed" ? t("status.closedShort") : t("status.openShort")}
                      </Badge>
                      {phase.kappa !== null ? (
                        <span className={`chip ${kappaTone(phase.kappa)}`}>
                          {t("dashboard.kappa", { n: n(phase.kappa.toFixed(2)) })}
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-2 text-[11px] text-slate-400">
                      {t("phases.meta", {
                        items: n(phase.items),
                        assignments: n(phase.assignments),
                        percent: pct(phase.percent),
                        version: n(phase.guideline_version),
                        date: date(phase.created_at),
                      })}
                    </p>
                  </div>
                  {readOnly ? null : (
                    <div className="flex gap-2">
                      {phase.status === "open" ? (
                        <Button size="sm" onClick={() => void close(phase)} disabled={busy}>
                          {t("phases.closeAndCompute")}
                        </Button>
                      ) : null}
                      <Button size="sm" variant="danger" onClick={() => void remove(phase)}>
                        {t("common.delete")}
                      </Button>
                    </div>
                  )}
                </div>
                <Progress value={progress} className="mt-4" tone={phase.status === "closed" ? "brand" : "mint"} />
                <div className="mt-3 flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                  {phase.annotators.map((person) => (
                    <span key={person.user_id} className="flex items-center gap-1 rounded-xl bg-slate-50 px-2 py-1">
                      {t("phases.perAnnotator", { name: person.name, done: n(person.done), total: n(person.total) })}
                      {readOnly ? null : (
                        <button
                          type="button"
                          onClick={() => startRemove(phase, person)}
                          className="ms-1 font-bold text-rose-500 hover:text-rose-700"
                          aria-label={t("phases.removeAnnotator")}
                        >
                          ×
                        </button>
                      )}
                    </span>
                  ))}
                </div>
                <div className="mt-2">
                  {readOnly ? null : addingTo === phase.id ? (
                    <div className="flex flex-wrap items-center gap-2">
                      {project.annotators
                        .filter((member) => !phase.annotators.some((person) => person.user_id === member.id))
                        .map((member) => (
                          <button
                            key={member.id}
                            type="button"
                            onClick={() => void addAnnotator(phase, member.id)}
                            className="rounded-xl border border-slate-100 px-2 py-1 text-[11px] font-bold text-slate-600 hover:border-brand-200 hover:text-brand-700"
                          >
                            {member.name}
                          </button>
                        ))}
                      {project.annotators.every((member) => phase.annotators.some((person) => person.user_id === member.id)) ? (
                        <span className="text-[11px] text-slate-400">{t("phases.noMoreMembers")}</span>
                      ) : null}
                      <Button size="sm" variant="ghost" onClick={() => setAddingTo(null)}>
                        {t("common.close")}
                      </Button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setAddingTo(phase.id)}
                      className="text-[11px] font-bold text-brand-600 hover:underline"
                    >
                      + {t("phases.addAnnotator")}
                    </button>
                  )}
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
        {readOnly ? null : (
        <Card>
          <SectionTitle title={t("phases.newTitle")} hint={t("phases.newHint")} />
          <div className="space-y-4">
            <div>
              <span className="label">{t("phases.modeLabel")}</span>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { key: "overlap", title: t("mode.overlap"), hint: t("phases.overlapHint") },
                  { key: "single", title: t("mode.single"), hint: t("phases.singleHint") },
                  { key: "review", title: t("mode.review"), hint: t("phases.reviewHint") },
                ].map((option) => (
                  <button
                    key={option.key}
                    type="button"
                    onClick={() => {
                      setMode(option.key as "overlap" | "single" | "review");
                      setShare(option.key === "single" ? 100 : 10);
                    }}
                    className={`rounded-2xl border px-3 py-3 text-start transition ${
                      mode === option.key ? "border-brand-300 bg-brand-50" : "border-slate-100 hover:border-slate-200"
                    }`}
                  >
                    <span className="block text-sm font-bold text-slate-800">{option.title}</span>
                    <span className="mt-0.5 block text-[11px] text-slate-400">{option.hint}</span>
                  </button>
                ))}
              </div>
            </div>
            <Field label={t("phases.shareLabel")} hint={t("phases.shareHint")}>
              <Input type="number" min={1} max={100} value={share} onChange={(event) => setShare(Number(event.target.value))} />
            </Field>
            <div>
              <span className="label">{t("phases.annotatorsLabel")}</span>
              <div className="space-y-2">
                {project.annotators.length === 0 ? (
                  <Notice tone="amber">{t("phases.addMembersFirst")}</Notice>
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
              {busy ? t("project.creating") : t("phases.createAndDistribute")}
            </Button>
            <p className="text-[11px] leading-6 text-slate-400">{t("phases.kappaNote")}</p>
          </div>
        </Card>
        )}

        {closedPhases.length > 0 ? (
          <Card>
            <SectionTitle title={t("phases.halfTitle")} hint={t("phases.halfHint")} />
            <div className="space-y-4">
              <Field label={t("phases.halfParentLabel")}>
                <Select value={halfSource} onChange={(event) => setHalfParent(Number(event.target.value))}>
                  {closedPhases.map((phase) => (
                    <option key={phase.id} value={phase.id}>
                      {t("phase.label", { n: n(phase.label) })}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={t("phases.halfConditionLabel")}>
                <Select
                  value={halfCondition}
                  onChange={(event) => setHalfCondition(event.target.value as "disagreement" | "all")}
                >
                  <option value="disagreement">{t("phases.halfConditionDisagreement")}</option>
                  <option value="all">{t("phases.halfConditionAll")}</option>
                </Select>
              </Field>
              <div>
                <span className="label">{t("phases.annotatorsLabel")}</span>
                <div className="space-y-2">
                  {project.annotators.map((person) => {
                    const active = halfPeople.includes(person.id);
                    return (
                      <button
                        key={person.id}
                        type="button"
                        onClick={() => setHalfPeople((rows) => (active ? rows.filter((id) => id !== person.id) : [...rows, person.id]))}
                        className={`flex w-full items-center justify-between rounded-2xl border px-3 py-2 text-sm transition ${
                          active ? "border-brand-200 bg-brand-50 text-brand-700" : "border-slate-100 text-slate-600"
                        }`}
                      >
                        <span className="font-bold">{person.name}</span>
                        <span className="text-[11px]" dir="ltr">@{person.username}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
              <Button className="w-full" disabled={busy || halfPeople.length === 0} onClick={() => void createHalf()}>
                {busy ? t("project.creating") : t("phases.halfCreate")}
              </Button>
            </div>
          </Card>
        ) : null}

        <Card>
          <SectionTitle title={t("phases.rulesTitle")} />
          <ul className="space-y-2 text-[11px] leading-6 text-slate-500">
            <li>• {t("phases.rule1")}</li>
            <li>• {t("phases.rule2")}</li>
            <li>• {t("phases.rule3")}</li>
            <li>• {t("phases.rule4")}</li>
          </ul>
        </Card>
      </div>

      {removing ? (
        <div className="fixed inset-0 z-40 grid place-items-center bg-slate-900/30 p-4 backdrop-blur-sm">
          <Card className="w-full max-w-md">
            <p className="text-sm font-black text-slate-900">
              {t("phases.removeAnnotatorTitle", { name: removing.person.name, n: n(removing.phase.label) })}
            </p>
            <p className="mt-2 text-xs leading-6 text-slate-600">
              {t("phases.removeAnnotatorBody", { name: removing.person.name, count: n(removing.person.done) })}
            </p>
            <div className="mt-4">
              <span className="label">{t("phases.transferTo")}</span>
              <Select value={transferTo} onChange={(event) => setTransferTo(event.target.value)}>
                <option value="">{t("phases.pickTransferTarget")}</option>
                {removing.phase.annotators
                  .filter((person) => person.user_id !== removing.person.user_id)
                  .map((person) => (
                    <option key={person.user_id} value={person.user_id}>
                      {person.name}
                    </option>
                  ))}
              </Select>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button size="sm" variant="danger" onClick={() => void removeAnnotator(removing.phase, removing.person, "delete")}>
                {t("phases.deleteLabels")}
              </Button>
              <Button size="sm" onClick={() => void removeAnnotator(removing.phase, removing.person, "transfer")} disabled={!transferTo}>
                {t("phases.transferLabels")}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setRemoving(null)}>
                {t("common.close")}
              </Button>
            </div>
          </Card>
        </div>
      ) : null}
    </div>
  );
}

function ModeBadge({ mode }: { mode: string }) {
  const { t } = useI18n();
  return (
    <Badge tone={mode === "overlap" ? "amber" : mode === "review" ? "teal" : "brand"}>
      {mode === "overlap" ? t("mode.overlap") : mode === "review" ? t("mode.review") : t("mode.single")}
    </Badge>
  );
}
