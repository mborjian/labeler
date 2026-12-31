"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { Shell } from "@/components/Shell";
import { Badge, Button, Card, Empty, Notice, Progress, Spinner, Stat } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { kappaTone } from "@/lib/format";
import type { ProjectSummary, WorkPhase } from "@/lib/types";

export default function DashboardPage() {
  const { user } = useAuth();
  const { t, n, pct, locale } = useI18n();
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [work, setWork] = useState<WorkPhase[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    const request = user.role !== "annotator"
      ? api<ProjectSummary[]>("/api/projects").then((rows) => {
          setProjects(rows);
          setWork([]);
        })
      : api<WorkPhase[]>("/api/work").then((rows) => {
          setWork(rows);
          setProjects([]);
        });
    request
      .catch((problem) => setError(problem instanceof Error ? problem.message : t("dashboard.loadFailed")))
      .finally(() => setLoading(false));
  }, [user, t]);

  if (!user || user.role === "annotator") {
    return (
      <Shell title={t("dashboard.myWorkTitle")}>
        {loading ? <Spinner /> : null}
        {error ? <Notice tone="rose">{error}</Notice> : null}
        {!loading && work.length === 0 ? (
          <Empty title={t("dashboard.noWorkTitle")} hint={t("dashboard.noWorkHint")} />
        ) : null}
        <div className="grid gap-4 md:grid-cols-2">
          {work.map((row) => {
            const progress = row.total ? (row.done / row.total) * 100 : 0;
            return (
              <Card key={row.phase_id}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-slate-400">{row.project_name}</p>
                    <h2 className="mt-1 text-lg font-black text-slate-900">{t("phase.label", { n: n(row.phase_label) })}</h2>
                    <div className="mt-2 flex gap-2">
                      <Badge tone={row.mode === "overlap" ? "amber" : row.mode === "review" ? "teal" : "brand"}>
                        {row.mode === "overlap" ? t("mode.overlap") : row.mode === "review" ? t("mode.review") : t("mode.single")}
                      </Badge>
                      {row.status === "closed" ? <Badge>{t("status.closedShort")}</Badge> : null}
                    </div>
                  </div>
                  <span className="text-2xl font-black text-brand-600">{n(row.remaining)}</span>
                </div>
                <Progress value={progress} className="mt-5" tone="mint" />
                <p className="mt-2 text-xs text-slate-500">
                  {t("dashboard.progressLine", {
                    done: n(row.done),
                    total: n(row.total),
                    percent: pct(progress),
                  })}
                </p>
                <Link href={`/work/${row.phase_id}`} className="mt-4 block">
                  <Button className="w-full">
                    {row.remaining
                      ? row.mode === "review" ? t("work.startReview") : t("dashboard.continueLabeling")
                      : t("dashboard.reviewPhase")}
                  </Button>
                </Link>
              </Card>
            );
          })}
        </div>
      </Shell>
    );
  }

  const totalItems = projects.reduce((sum, row) => sum + row.items, 0);
  const totalDone = projects.reduce((sum, row) => sum + row.annotated, 0);

  return (
    <Shell
      title={t("dashboard.greeting", { name: user.name })}
      actions={
        user.role === "admin" ? (
          <Link href="/projects/new">
            <Button>{t("dashboard.newProject")}</Button>
          </Link>
        ) : null
      }
    >
      {loading ? <Spinner /> : null}
      {error ? <Notice tone="rose">{error}</Notice> : null}

      {!loading ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat label={t("dashboard.statProjects")} value={n(projects.length)} hint={t("dashboard.statProjectsHint")} />
            <Stat label={t("dashboard.statItems")} value={n(totalItems)} tone="slate" hint={t("dashboard.statItemsHint")} />
            <Stat label={t("dashboard.statLabeled")} value={n(totalDone)} tone="mint" hint={t("dashboard.statLabeledHint")} />
            <Stat
              label={t("dashboard.statRemaining")}
              value={n(Math.max(totalItems - totalDone, 0))}
              tone="amber"
              hint={t("dashboard.statRemainingHint")}
            />
          </div>

          <h2 className="mb-4 mt-8 text-lg font-black text-slate-900">{t("dashboard.projects")}</h2>
          {projects.length === 0 ? (
            <Empty
              title={t("dashboard.emptyTitle")}
              hint={t("dashboard.emptyHint")}
              action={
                user.role === "admin" ? (
                  <Link href="/projects/new">
                    <Button>{t("dashboard.createFirst")}</Button>
                  </Link>
                ) : undefined
              }
            />
          ) : (
            <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
              {projects.map((project) => {
                const progress = project.items ? (project.annotated / project.items) * 100 : 0;
                return (
                  <Card key={project.id} className="flex flex-col justify-between transition hover:-translate-y-0.5 hover:shadow-lg">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="text-lg font-black text-slate-900">{project.name}</h3>
                        <p className="mt-1 text-xs text-slate-400">
                          {t("dashboard.labelsAndPhases", { labels: n(project.labels), phases: n(project.phases) })}
                        </p>
                      </div>
                      <Badge tone={project.status === "completed" ? "green" : "brand"}>
                        {project.status === "completed" ? t("status.completed") : t("status.running")}
                      </Badge>
                    </div>
                    <div className="mt-6">
                      <div className="mb-2 flex items-center justify-between text-xs text-slate-500">
                        <span>{t("dashboard.progressTitle")}</span>
                        <span className="font-bold text-slate-700">{pct(progress)}</span>
                      </div>
                      <Progress value={progress} tone="mint" />
                      <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
                        <span>{t("dashboard.itemsOf", { done: n(project.annotated), total: n(project.items) })}</span>
                        {project.kappa !== null ? (
                          <span className={`chip ${kappaTone(project.kappa)}`}>
                            {t("dashboard.kappa", { n: n(project.kappa.toFixed(2)) })}
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <Link href={`/projects/${project.id}`} className="mt-5">
                      <Button variant="soft" className="w-full">
                        {user.role === "observer" ? t("dashboard.view") : t("dashboard.manage")}
                      </Button>
                    </Link>
                  </Card>
                );
              })}
            </div>
          )}
        </>
      ) : null}
    </Shell>
  );
}
