"use client";

import { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";

import { useI18n } from "@/lib/i18n";

export function cn(...values: (string | false | null | undefined)[]) {
  return values.filter(Boolean).join(" ");
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "ghost" | "outline" | "danger" | "soft";
  size?: "sm" | "md" | "lg";
}

export function Button({ variant = "primary", size = "md", className, ...props }: ButtonProps) {
  const variants: Record<string, string> = {
    primary:
      "bg-gradient-to-l from-brand-600 to-brand-500 text-white shadow-lg shadow-brand-500/25 hover:brightness-110",
    soft: "bg-brand-50 text-brand-700 hover:bg-brand-100",
    outline: "border border-slate-200 bg-white text-slate-700 hover:border-brand-300 hover:text-brand-700",
    ghost: "text-slate-600 hover:bg-slate-100",
    danger: "bg-rose-50 text-rose-600 hover:bg-rose-100",
  };
  const sizes: Record<string, string> = {
    sm: "px-3 py-1.5 text-xs rounded-xl",
    md: "px-4 py-2.5 text-sm rounded-2xl",
    lg: "px-6 py-3.5 text-base rounded-2xl",
  };
  return (
    <button
      className={cn(
        "inline-flex items-center justify-center gap-2 font-bold transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50",
        variants[variant],
        sizes[size],
        className,
      )}
      {...props}
    />
  );
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn("card p-6", className)}>{children}</div>;
}

export function SectionTitle({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="mb-4 flex items-start justify-between gap-3">
      <div>
        <h2 className="text-lg font-black text-slate-900">{title}</h2>
        {hint ? <p className="mt-1 text-xs text-slate-500">{hint}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-[11px] text-slate-400">{hint}</span> : null}
    </label>
  );
}

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cn("field", props.className)} />;
}

export function Textarea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={cn("field min-h-28 leading-7", props.className)} />;
}

export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={cn("field", props.className)} />;
}

export function Badge({ tone = "slate", children }: { tone?: string; children: ReactNode }) {
  const tones: Record<string, string> = {
    slate: "bg-slate-100 text-slate-600",
    brand: "bg-brand-50 text-brand-700",
    green: "bg-emerald-100 text-emerald-700",
    amber: "bg-amber-100 text-amber-700",
    rose: "bg-rose-100 text-rose-700",
    teal: "bg-teal-100 text-teal-700",
  };
  return <span className={cn("chip", tones[tone] ?? tones.slate)}>{children}</span>;
}

export function Progress({ value, className, tone = "brand" }: { value: number; className?: string; tone?: string }) {
  const tones: Record<string, string> = {
    brand: "from-brand-600 to-brand-500",
    mint: "from-mint-600 to-mint-500",
    amber: "from-amber-500 to-amber-400",
  };
  return (
    <div className={cn("h-2.5 w-full overflow-hidden rounded-full bg-slate-100", className)}>
      <div
        className={cn("h-full rounded-full bg-gradient-to-l transition-all", tones[tone] ?? tones.brand)}
        style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
      />
    </div>
  );
}

export function Stat({ label, value, hint, tone = "brand" }: { label: string; value: ReactNode; hint?: string; tone?: string }) {
  const tones: Record<string, string> = {
    brand: "from-brand-50 to-white text-brand-700",
    mint: "from-emerald-50 to-white text-emerald-700",
    amber: "from-amber-50 to-white text-amber-700",
    slate: "from-slate-50 to-white text-slate-700",
  };
  return (
    <div className={cn("rounded-3xl border border-white/70 bg-gradient-to-bl p-5 shadow-sm", tones[tone] ?? tones.brand)}>
      <p className="text-xs font-bold opacity-80">{label}</p>
      <p className="mt-2 text-3xl font-black tabular-nums">{value}</p>
      {hint ? <p className="mt-1 text-[11px] opacity-70">{hint}</p> : null}
    </div>
  );
}

export function Empty({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="rounded-3xl border border-dashed border-slate-200 bg-white/60 p-10 text-center">
      <p className="text-sm font-bold text-slate-700">{title}</p>
      {hint ? <p className="mx-auto mt-2 max-w-md text-xs leading-6 text-slate-500">{hint}</p> : null}
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
    </div>
  );
}

export function Spinner({ label }: { label?: string }) {
  const { t } = useI18n();
  return (
    <div className="flex items-center justify-center gap-3 py-10 text-sm text-slate-500">
      <span className="size-5 animate-spin rounded-full border-2 border-brand-200 border-t-brand-600" />
      {label ?? t("common.loading")}
    </div>
  );
}

export function Notice({ tone = "brand", children }: { tone?: "brand" | "amber" | "rose" | "green"; children: ReactNode }) {
  const tones = {
    brand: "border-brand-100 bg-brand-50/70 text-brand-800",
    amber: "border-amber-100 bg-amber-50 text-amber-800",
    rose: "border-rose-100 bg-rose-50 text-rose-700",
    green: "border-emerald-100 bg-emerald-50 text-emerald-800",
  };
  return <div className={cn("rounded-2xl border px-4 py-3 text-xs leading-6", tones[tone])}>{children}</div>;
}
