export type Role = "admin" | "annotator" | "observer";

export interface User {
  id: number;
  username: string;
  name: string;
  role: Role;
  is_active?: boolean;
  assignments_done?: number;
  annotations?: number;
}

export interface Label {
  id: number;
  name: string;
  color: string;
  shortcut: string;
  description: string;
}

export interface Phase {
  id: number;
  idx: number;
  label: string;
  parent_phase_id: number | null;
  condition: string;
  mode: "overlap" | "single" | "review";
  percent: number;
  status: "open" | "closed";
  kappa: number | null;
  kappa_label: string;
  agreement: number | null;
  proposal: string;
  guideline_version: number;
  guideline_changed?: boolean;
  items: number;
  assignments: number;
  completed: number;
  created_at: string;
  closed_at: string | null;
  annotators: { user_id: number; name: string; total: number; done: number }[];
  advice?: Advice;
}

export interface Advice {
  mode: "overlap" | "single";
  percent: number;
  label: string;
  message: string;
}

export interface ProjectSummary {
  id: number;
  name: string;
  status: string;
  items: number;
  annotated: number;
  remaining: number;
  labels: number;
  phases: number;
  kappa: number | null;
  created_at: string;
}

export interface ProjectDetail {
  id: number;
  name: string;
  description: string;
  status: string;
  created_at: string;
  kappa_threshold: number;
  blind_mode: boolean;
  labels: Label[];
  guideline: { version: number; content: string; created_at: string } | null;
  annotators: { id: number; username: string; name: string }[];
  observers: { id: number; username: string; name: string }[];
  stats: {
    items: number;
    annotated: number;
    remaining: number;
    annotations: number;
    by_label: { id: number; name: string; color: string; count: number }[];
    by_annotator: { id: number; name: string; count: number }[];
    phases: Phase[];
  };
}

export interface WorkPhase {
  phase_id: number;
  phase_idx: number;
  phase_label: string;
  mode: string;
  status: string;
  project_id: number;
  project_name: string;
  total: number;
  done: number;
  remaining: number;
}

export interface ReviewVote {
  user_id: number;
  name: string;
  label_id: number | null;
  label: string;
}

export interface ReviewPayload {
  votes: ReviewVote[];
  suggestion: string | null;
  final: string | null;
}

export interface NextPayload {
  phase_id: number;
  phase_idx: number;
  phase_label: string;
  phase_status: string;
  phase_mode: "overlap" | "single" | "review";
  project_id: number;
  project_name: string;
  progress: { total: number; done: number; remaining: number };
  labels: Label[];
  blind: boolean;
  guideline_version: number;
  done: boolean;
  reason?: string;
  assignment_id?: number;
  item?: { id: number; text: string; lead: string; source: string; date: string; url: string };
  review?: ReviewPayload;
}
