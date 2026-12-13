"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { Shell } from "@/components/Shell";
import { Badge, Button, Card, Empty, Notice, Progress, Spinner } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import type { ProjectDetail, WorkPhase } from "@/lib/types";

export default function WorkPage() {
  const { user } = useAuth();
  const { t, n, pct } = useI18n();
  const [rows, setRows] = useState<WorkPhase[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [guide, setGuide] = useState<{ project: string; content: string; version: number } | null>(null);

  useEffect(() => {
    api<WorkPhase[]>("/api/work")
      .then(setRows)
      .catch((problem) => setError(problem instanceof Error ? problem.message : t("work.loadFailed")))
      .finally(() => setLoading(false));
  }, [t]);

  async function showGuideline(projectId: number, projectName: string) {
    try {
      const project = await api<ProjectDetail>(`/api/projects/${projectId}`);
      setGuide({
        project: projectName,
        content: project.guideline?.content ?? t("work.guidelineMissing"),
        version: project.guideline?.version ?? 0,
      });
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : t("work.guidelineFailed"));
    }
  }

  return (
    <Shell
      title={t("work.title")}
      subtitle={t("work.subtitle", { name: user?.name ?? "" })}
    >
      {loading ? <Spinner /> : null}
      {error ? <Notice tone="rose">{error}</Notice> : null}

      {guide ? (
        <Card className="mb-5 border-brand-100 bg-brand-50/40">
          <div className="mb-3 flex items-center justify-between gap-2">
            <p className="text-sm font-black text-slate-800">
              {t("work.guidelineTitle", { project: guide.project, version: n(guide.version) })}
            </p>
            <Button size="sm" variant="ghost" onClick={() => setGuide(null)}>
              {t("common.close")}
            </Button>
          </div>
          <p className="whitespace-pre-wrap text-xs leading-7 text-slate-600">{guide.content}</p>
        </Card>
      ) : null}

      {!loading && rows.length === 0 ? (
        <Empty title={t("work.emptyTitle")} hint={t("work.emptyHint")} />
      ) : null}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {rows.map((row) => {
          const progress = row.total ? (row.done / row.total) * 100 : 0;
          const finished = row.remaining === 0;
          return (
            <Card key={row.phase_id} className="flex flex-col">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs text-slate-400">{row.project_name}</p>
                  <h2 className="mt-1 text-lg font-black text-slate-900">{t("phase.label", { n: n(row.phase_idx) })}</h2>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <Badge tone={row.mode === "overlap" ? "amber" : "brand"}>
                    {row.mode === "overlap" ? t("mode.overlap") : t("mode.single")}
                  </Badge>
                  {finished ? <Badge tone="green">{t("work.finished")}</Badge> : null}
                </div>
              </div>

              <div className="mt-5">
                <Progress value={progress} tone="mint" />
                <p className="mt-2 text-xs text-slate-500">
                  {t("work.progressLine", { done: n(row.done), total: n(row.total), percent: pct(progress) })}
                </p>
              </div>

              <div className="mt-4 flex items-center justify-between text-xs">
                <button
                  onClick={() => void showGuideline(row.project_id, row.project_name)}
                  className="font-bold text-brand-600 hover:underline"
                >
                  {t("work.guidelineLink")}
                </button>
                <span className="text-slate-400">{t("work.remaining", { n: n(row.remaining) })}</span>
              </div>

              <Link href={`/work/${row.phase_id}`} className="mt-4">
                <Button className="w-full" variant={finished ? "outline" : "primary"}>
                  {finished ? t("work.review") : t("work.start")}
                </Button>
              </Link>
            </Card>
          );
        })}
      </div>
    </Shell>
  );
}
