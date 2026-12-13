"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { Shell } from "@/components/Shell";
import { Badge, Button, Card, Empty, Notice, Progress, Spinner, Stat } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { faNum, kappaTone, percent } from "@/lib/format";
import type { ProjectSummary, WorkPhase } from "@/lib/types";

export default function DashboardPage() {
  const { user } = useAuth();
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [work, setWork] = useState<WorkPhase[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    const request = user.role === "admin"
      ? api<ProjectSummary[]>("/api/projects").then((rows) => {
          setProjects(rows);
          setWork([]);
        })
      : api<WorkPhase[]>("/api/work").then((rows) => {
          setWork(rows);
          setProjects([]);
        });
    request
      .catch((problem) => setError(problem instanceof Error ? problem.message : "بارگذاری نشد."))
      .finally(() => setLoading(false));
  }, [user]);

  if (user?.role !== "admin") {
    return (
      <Shell title="کارهای من" subtitle="فازهایی که برای شما تعیین شده است.">
        {loading ? <Spinner /> : null}
        {error ? <Notice tone="rose">{error}</Notice> : null}
        {!loading && work.length === 0 ? (
          <Empty title="فعلاً کاری ندارید" hint="وقتی مدیر فاز تازه‌ای بسازد، اینجا نمایش داده می‌شود." />
        ) : null}
        <div className="grid gap-4 md:grid-cols-2">
          {work.map((row) => {
            const progress = row.total ? (row.done / row.total) * 100 : 0;
            return (
              <Card key={row.phase_id}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-slate-400">{row.project_name}</p>
                    <h2 className="mt-1 text-lg font-black text-slate-900">فاز {faNum(row.phase_idx)}</h2>
                    <div className="mt-2 flex gap-2">
                      <Badge tone={row.mode === "overlap" ? "amber" : "brand"}>
                        {row.mode === "overlap" ? "هم‌پوشان" : "تک‌برچسب‌زن"}
                      </Badge>
                      {row.status === "closed" ? <Badge>بسته‌شده</Badge> : null}
                    </div>
                  </div>
                  <span className="text-2xl font-black text-brand-600">{faNum(row.remaining)}</span>
                </div>
                <Progress value={progress} className="mt-5" tone="mint" />
                <p className="mt-2 text-xs text-slate-500">
                  {faNum(row.done)} از {faNum(row.total)} آیتم برچسب خورده — {percent(progress)} کامل
                </p>
                <Link href={`/work/${row.phase_id}`} className="mt-4 block">
                  <Button className="w-full">{row.remaining ? "ادامهٔ برچسب‌زنی" : "مرور فاز"}</Button>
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
      title={`سلام ${user.name}`}
      subtitle="وضعیت پروژه‌ها، داده‌های برچسب‌خورده و باقی‌مانده در یک نگاه."
      actions={
        <Link href="/projects/new">
          <Button>پروژهٔ تازه</Button>
        </Link>
      }
    >
      {loading ? <Spinner /> : null}
      {error ? <Notice tone="rose">{error}</Notice> : null}

      {!loading ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat label="پروژه‌ها" value={faNum(projects.length)} hint="همهٔ پروژه‌های فعال" />
            <Stat label="کل داده" value={faNum(totalItems)} tone="slate" hint="آیتم در همهٔ پروژه‌ها" />
            <Stat label="برچسب‌خورده" value={faNum(totalDone)} tone="mint" hint="دارای حداقل یک برچسب" />
            <Stat
              label="باقی‌مانده"
              value={faNum(Math.max(totalItems - totalDone, 0))}
              tone="amber"
              hint="در انتظار برچسب"
            />
          </div>

          <h2 className="mb-4 mt-8 text-lg font-black text-slate-900">پروژه‌ها</h2>
          {projects.length === 0 ? (
            <Empty
              title="هنوز پروژه‌ای نساخته‌اید"
              hint="دیتاست خام را بارگذاری کنید، برچسب‌ها و راهنما را بنویسید و برچسب‌زنندگان را مشخص کنید."
              action={
                <Link href="/projects/new">
                  <Button>ساخت نخستین پروژه</Button>
                </Link>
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
                          {faNum(project.labels)} برچسب · {faNum(project.phases)} فاز
                        </p>
                      </div>
                      <Badge tone={project.status === "completed" ? "green" : "brand"}>
                        {project.status === "completed" ? "پایان‌یافته" : "در جریان"}
                      </Badge>
                    </div>
                    <div className="mt-6">
                      <div className="mb-2 flex items-center justify-between text-xs text-slate-500">
                        <span>پیشرفت برچسب‌زنی</span>
                        <span className="font-bold text-slate-700">{percent(progress)}</span>
                      </div>
                      <Progress value={progress} tone="mint" />
                      <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
                        <span>
                          {faNum(project.annotated)} / {faNum(project.items)} آیتم
                        </span>
                        {project.kappa !== null ? (
                          <span className={`chip ${kappaTone(project.kappa)}`}>کاپا {faNum(project.kappa.toFixed(2))}</span>
                        ) : null}
                      </div>
                    </div>
                    <Link href={`/projects/${project.id}`} className="mt-5">
                      <Button variant="soft" className="w-full">مدیریت پروژه</Button>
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
