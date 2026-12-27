"use client";

import { useEffect, useState } from "react";

import { Markdown } from "@/components/Markdown";
import { Badge, Button, Card, Field, Input, Notice, Progress, SectionTitle, Select, Textarea } from "@/components/ui";
import { api, downloadFile } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import type { Label, ProjectDetail, User } from "@/lib/types";

const COLORS = ["#ef4444", "#10b981", "#6366f1", "#f59e0b", "#0ea5e9", "#a855f7", "#64748b"];

export function LabelsTab({
  project,
  reload,
  readOnly = false,
}: {
  project: ProjectDetail;
  reload: () => Promise<void>;
  readOnly?: boolean;
}) {
  const { t } = useI18n();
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
      setMessage(t("labels.saved"));
    } catch (problem) {
      setMessage(problem instanceof Error ? problem.message : t("labels.saveFailed"));
    }
  }

  async function remove(label: Label) {
    if (!window.confirm(t("labels.confirmDelete", { name: label.name }))) return;
    try {
      await api(`/api/labels/${label.id}`, { method: "DELETE" });
      await reload();
    } catch (problem) {
      setMessage(problem instanceof Error ? problem.message : t("labels.deleteFailed"));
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
      setMessage(problem instanceof Error ? problem.message : t("labels.addFailed"));
    }
  }

  return (
    <div className="space-y-5">
      <Card>
        <SectionTitle title={t("labels.title")} hint={t("labels.hint")} />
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
                    disabled={readOnly}
                    onChange={(event) => setDrafts({ ...drafts, [label.id]: { ...draft, name: event.target.value } })}
                    className="flex-1"
                  />
                  <Input
                    value={draft.shortcut}
                    disabled={readOnly}
                    onChange={(event) => setDrafts({ ...drafts, [label.id]: { ...draft, shortcut: event.target.value } })}
                    className="w-16 text-center"
                  />
                  {readOnly ? null : (
                    <>
                      <Button size="sm" variant="soft" onClick={() => void save(draft)}>
                        {t("common.save")}
                      </Button>
                      <Button size="sm" variant="danger" onClick={() => void remove(label)}>
                        {t("common.delete")}
                      </Button>
                    </>
                  )}
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {readOnly ? null : (
                    <>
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
                    </>
                  )}
                  <Input
                    value={draft.description}
                    disabled={readOnly}
                    onChange={(event) => setDrafts({ ...drafts, [label.id]: { ...draft, description: event.target.value } })}
                    className="mt-1 w-full text-xs"
                    placeholder={t("labels.descriptionPlaceholder")}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      {readOnly ? null : (
        <Card>
          <SectionTitle title={t("labels.addTitle")} />
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-40 flex-1">
            <Field label={t("common.name")}>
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
          <Button onClick={() => void add()}>{t("labels.add")}</Button>
        </div>
        </Card>
      )}
    </div>
  );
}

export function GuidelineTab({
  project,
  reload,
  readOnly = false,
}: {
  project: ProjectDetail;
  reload: () => Promise<void>;
  readOnly?: boolean;
}) {
  const { t, n, date } = useI18n();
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
      setMessage(t("guideline.saved", { version: n(result.version) }));
      await reload();
    } catch (problem) {
      setMessage(problem instanceof Error ? problem.message : t("guideline.saveFailed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-5 xl:grid-cols-[1.6fr_1fr]">
      <Card>
        <SectionTitle
          title={t("guideline.title")}
          hint={
            project.guideline
              ? t("guideline.versionLine", { version: n(project.guideline.version), date: date(project.guideline.created_at) })
              : t("guideline.notWritten")
          }
        />
        {message ? <Notice tone="green">{message}</Notice> : null}
        {readOnly ? (
          <div className="mt-4 rounded-2xl border border-slate-100 bg-white/70 p-4">
            <Markdown content={content} />
          </div>
        ) : (
          <Textarea
            value={content}
            onChange={(event) => setContent(event.target.value)}
            className="mt-4 min-h-72"
          />
        )}
        <div className="mt-4 flex items-center justify-between gap-3">
          <p className="text-[11px] text-slate-400">{t("guideline.note")}</p>
          {readOnly ? null : (
            <Button onClick={() => void save()} disabled={busy}>
              {busy ? t("guideline.saving") : t("guideline.saveNew")}
            </Button>
          )}
        </div>
      </Card>

      <Card>
        <SectionTitle title={t("guideline.historyTitle")} />
        <div className="space-y-2">
          {history.map((row) => (
            <details key={row.version} className="rounded-2xl border border-slate-100 p-3">
              <summary className="cursor-pointer text-xs font-bold text-slate-600">
                {t("guideline.versionLine", { version: n(row.version), date: date(row.created_at) })}
              </summary>
              <div className="mt-2">
                <Markdown content={row.content} />
              </div>
            </details>
          ))}
          {history.length === 0 ? <p className="text-xs text-slate-400">{t("guideline.historyEmpty")}</p> : null}
        </div>
      </Card>
    </div>
  );
}

export function TeamTab({
  project,
  reload,
  readOnly = false,
}: {
  project: ProjectDetail;
  reload: () => Promise<void>;
  readOnly?: boolean;
}) {
  const { t } = useI18n();
  const [users, setUsers] = useState<User[]>([]);
  const [selected, setSelected] = useState<number[]>(project.annotators.map((row) => row.id));
  const [selectedObservers, setSelectedObservers] = useState<number[]>(project.observers.map((row) => row.id));
  const [form, setForm] = useState({ username: "", name: "", password: "" });
  const [message, setMessage] = useState("");

  useEffect(() => {
    setSelected(project.annotators.map((row) => row.id));
    setSelectedObservers(project.observers.map((row) => row.id));
  }, [project.annotators, project.observers]);

  useEffect(() => {
    if (readOnly) {
      setUsers([]);
      return;
    }
    api<User[]>("/api/users")
      .then(setUsers)
      .catch(() => setUsers([]));
  }, [readOnly]);

  async function save() {
    try {
      await api(`/api/projects/${project.id}/annotators`, {
        method: "PUT",
        body: JSON.stringify({ user_ids: [...selected, ...selectedObservers] }),
      });
      await reload();
      setMessage(t("team.saved"));
    } catch (problem) {
      setMessage(problem instanceof Error ? problem.message : t("labels.saveFailed"));
    }
  }

  async function changePassword(user: User) {
    const password = window.prompt(t("users.resetPrompt", { username: user.username }));
    if (!password) return;
    try {
      await api(`/api/users/${user.id}`, { method: "PATCH", body: JSON.stringify({ password }) });
      setMessage(t("users.resetDone", { username: user.username }));
    } catch (problem) {
      setMessage(problem instanceof Error ? problem.message : t("users.resetFailed"));
    }
  }

  async function createUser() {
    try {
      await api("/api/users", { method: "POST", body: JSON.stringify(form) });
      setForm({ username: "", name: "", password: "" });
      const rows = await api<User[]>("/api/users");
      setUsers(rows);
      setMessage(t("team.created"));
    } catch (problem) {
      setMessage(problem instanceof Error ? problem.message : t("team.createFailed"));
    }
  }

  const members = users.filter((user) => user.role !== "observer");
  const observers = users.filter((user) => user.role === "observer");

  if (readOnly) {
    return (
      <Card>
        <SectionTitle title={t("team.membersTitle")} hint={t("team.membersHint")} />
        {project.annotators.length === 0 ? (
          <p className="text-xs text-slate-400">{t("team.noAnnotators")}</p>
        ) : (
          <div className="mt-4 space-y-2">
            {project.annotators.map((person) => (
              <div
                key={person.id}
                className="flex items-center justify-between rounded-2xl border border-slate-100 px-4 py-3 text-sm"
              >
                <span className="font-bold text-slate-700">{person.name}</span>
                <span className="text-[11px] text-slate-400" dir="ltr">
                  @{person.username}
                </span>
              </div>
            ))}
          </div>
        )}
        <SectionTitle title={t("team.observersTitle")} hint={t("team.observersHint")} />
        {project.observers.length === 0 ? (
          <p className="text-xs text-slate-400">{t("team.noObservers")}</p>
        ) : (
          <div className="mt-4 space-y-2">
            {project.observers.map((person) => (
              <div
                key={person.id}
                className="flex items-center justify-between rounded-2xl border border-slate-100 px-4 py-3 text-sm"
              >
                <span className="font-bold text-slate-700">{person.name}</span>
                <span className="text-[11px] text-slate-400" dir="ltr">
                  @{person.username}
                </span>
              </div>
            ))}
          </div>
        )}
      </Card>
    );
  }

  return (
    <div className="grid gap-5 xl:grid-cols-[1.4fr_1fr]">
      <Card>
        <SectionTitle title={t("team.membersTitle")} hint={t("team.membersHint")} />
        {message ? <Notice tone="brand">{message}</Notice> : null}
        <div className="mt-4 space-y-2">
          {members.map((user) => {
            const active = selected.includes(user.id);
            return (
              <div
                key={user.id}
                className={`flex w-full items-center justify-between gap-2 rounded-2xl border px-4 py-3 text-sm transition ${
                  active ? "border-brand-200 bg-brand-50 text-brand-700" : "border-slate-100 text-slate-600"
                }`}
              >
                <button
                  type="button"
                  onClick={() =>
                    setSelected((rows) => (active ? rows.filter((id) => id !== user.id) : [...rows, user.id]))
                  }
                  className="flex flex-1 items-center justify-between gap-3 text-start"
                >
                  <span className="font-bold">{user.name}</span>
                  <span className="flex items-center gap-3 text-[11px]">
                    <span dir="ltr">@{user.username}</span>
                    <span className={`grid size-5 place-items-center rounded-full text-white ${active ? "bg-brand-600" : "bg-slate-200"}`}>
                      ✓
                    </span>
                  </span>
                </button>
                <Button size="sm" variant="ghost" onClick={() => void changePassword(user)}>
                  {t("users.passwordButton")}
                </Button>
              </div>
            );
          })}
          {members.length === 0 ? <p className="text-xs text-slate-400">{t("team.noAnnotators")}</p> : null}
        </div>
        <div className="mt-6 border-t border-slate-100 pt-4">
          <p className="text-sm font-black text-slate-800">{t("team.observersTitle")}</p>
          <p className="mt-1 text-[11px] text-slate-400">{t("team.observersHint")}</p>
          <div className="mt-3 space-y-2">
            {observers.map((user) => {
              const active = selectedObservers.includes(user.id);
              return (
                <div
                  key={user.id}
                  className={`flex w-full items-center justify-between gap-2 rounded-2xl border px-4 py-3 text-sm transition ${
                    active ? "border-brand-200 bg-brand-50 text-brand-700" : "border-slate-100 text-slate-600"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedObservers((rows) =>
                        active ? rows.filter((id) => id !== user.id) : [...rows, user.id],
                      )
                    }
                    className="flex flex-1 items-center justify-between gap-3 text-start"
                  >
                    <span className="font-bold">{user.name}</span>
                    <span className="flex items-center gap-3 text-[11px]">
                      <span dir="ltr">@{user.username}</span>
                      <span className={`grid size-5 place-items-center rounded-full text-white ${active ? "bg-brand-600" : "bg-slate-200"}`}>
                        ✓
                      </span>
                    </span>
                  </button>
                  <Button size="sm" variant="ghost" onClick={() => void changePassword(user)}>
                    {t("users.passwordButton")}
                  </Button>
                </div>
              );
            })}
            {observers.length === 0 ? <p className="text-xs text-slate-400">{t("team.noObservers")}</p> : null}
          </div>
        </div>
        <p className="mt-3 text-[11px] leading-6 text-slate-400">{t("team.observerNote")}</p>
        <Button className="mt-4" onClick={() => void save()}>
          {t("team.saveMembers")}
        </Button>
      </Card>

      <Card>
        <SectionTitle title={t("team.newTitle")} hint={t("team.newHint")} />
        <div className="space-y-3">
          <Field label={t("team.displayName")}>
            <Input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
          </Field>
          <Field label={t("team.username")}>
            <Input
              dir="ltr"
              className="text-left"
              value={form.username}
              onChange={(event) => setForm({ ...form, username: event.target.value })}
            />
          </Field>
          <Field label={t("team.password")}>
            <Input
              dir="ltr"
              className="text-left"
              value={form.password}
              onChange={(event) => setForm({ ...form, password: event.target.value })}
            />
          </Field>
          <Button variant="soft" className="w-full" onClick={() => void createUser()}>
            {t("team.create")}
          </Button>
        </div>
      </Card>
    </div>
  );
}

export function ExportTab({ project }: { project: ProjectDetail }) {
  const { t, n, pct } = useI18n();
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
      setMessage(problem instanceof Error ? problem.message : t("export.previewFailed"));
    }
  }

  async function runDownload() {
    setBusy(true);
    try {
      await downloadFile(`/api/projects/${project.id}/export?${query()}`,
        `${project.name.replace(/\s+/g, "-")}-export.${format}`);
    } catch (problem) {
      setMessage(problem instanceof Error ? problem.message : t("export.downloadFailed"));
    } finally {
      setBusy(false);
    }
  }

  const total = Object.values(preview?.by_label ?? {}).reduce((sum, value) => sum + value, 0);
  const droppedReason: Record<string, string> = {
    unlabeled: t("export.droppedUnlabeled"),
    disagreement: t("export.droppedDisagreement"),
    duplicate: t("export.droppedDuplicate"),
  };

  return (
    <div className="grid gap-5 xl:grid-cols-[1.4fr_1fr]">
      <Card>
        <SectionTitle title={t("export.conditionsTitle")} hint={t("export.conditionsHint")} />
        <div className="space-y-3">
          {[
            { label: t("export.onlyComplete"), value: onlyComplete, set: setOnlyComplete, hint: t("export.onlyCompleteHint") },
            { label: t("export.dropDisagreements"), value: dropDisagreements, set: setDropDisagreements, hint: t("export.dropDisagreementsHint") },
            { label: t("export.dedupe"), value: dedupe, set: setDedupe, hint: t("export.dedupeHint") },
            { label: t("export.balance"), value: balance, set: setBalance, hint: t("export.balanceHint") },
          ].map((row) => (
            <button
              key={row.label}
              type="button"
              onClick={() => row.set(!row.value)}
              className={`flex w-full items-start justify-between gap-4 rounded-2xl border px-4 py-3 text-start transition ${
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
            <Field label={t("export.capLabel")} hint={t("export.capHint")}>
              <Input type="number" min={0} value={cap} onChange={(event) => setCap(Number(event.target.value))} />
            </Field>
            <Field label={t("export.formatLabel")}>
              <Select value={format} onChange={(event) => setFormat(event.target.value)}>
                <option value="jsonl">JSONL</option>
                <option value="csv">CSV</option>
              </Select>
            </Field>
          </div>
        </div>
        <p className="mt-3 text-[11px] text-slate-400">{t("export.votesHint")}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => void runPreview()}>
            {t("export.previewCount")}
          </Button>
          <Button onClick={() => void runDownload()} disabled={busy}>
            {busy ? t("project.creating") : t("export.download")}
          </Button>
        </div>
        {message ? <div className="mt-3"><Notice tone="rose">{message}</Notice></div> : null}
      </Card>

      <Card>
        <SectionTitle
          title={t("export.previewTitle")}
          hint={preview ? t("export.previewRows", { n: n(preview.rows) }) : t("export.previewEmpty")}
        />
        {preview ? (
          <div className="space-y-3">
            {Object.entries(preview.by_label).map(([label, count]) => (
              <div key={label}>
                <div className="mb-1 flex justify-between text-xs">
                  <span className="font-bold text-slate-700">{label || t("export.noLabel")}</span>
                  <span className="text-slate-500">{n(count)}</span>
                </div>
                <Progress value={total ? (count / total) * 100 : 0} tone="mint" />
              </div>
            ))}
            {preview.cap_per_label ? (
              <Badge tone="amber">{t("export.capBadge", { n: n(preview.cap_per_label) })}</Badge>
            ) : null}
            {Object.entries(preview.dropped).map(([key, value]) => (
              <p key={key} className="text-[11px] text-slate-400">
                {t("export.dropped", { reason: droppedReason[key] ?? key, n: n(value) })}
              </p>
            ))}
            <p className="text-[11px] text-slate-400">
              {t("export.coverage", {
                percent: pct(project.stats.items ? (preview.rows / project.stats.items) * 100 : 0),
              })}
            </p>
          </div>
        ) : (
          <p className="text-xs leading-6 text-slate-400">{t("export.previewHint")}</p>
        )}
      </Card>
    </div>
  );
}
