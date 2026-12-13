"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ReactNode } from "react";

import { useAuth } from "@/lib/auth";
import { cn } from "@/components/ui";

const ADMIN_LINKS = [
  { href: "/dashboard", label: "داشبورد", icon: "▦" },
  { href: "/projects/new", label: "پروژهٔ تازه", icon: "＋" },
  { href: "/users", label: "برچسب‌زنندگان", icon: "◉" },
];

const WORKER_LINKS = [{ href: "/work", label: "کارهای من", icon: "◈" }];

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <Link href="/dashboard" className="flex items-center gap-3">
      <span className="grid size-11 place-items-center rounded-2xl bg-gradient-to-bl from-brand-600 to-brand-500 text-lg font-black text-white shadow-lg shadow-brand-500/30">
        ب
      </span>
      {!compact ? (
        <span>
          <span className="block text-base font-black text-slate-900">لیبلر</span>
          <span className="block text-[11px] text-slate-500">سامانهٔ برچسب‌زنی داده</span>
        </span>
      ) : null}
    </Link>
  );
}

export function Shell({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const { user, signOut } = useAuth();
  const pathname = usePathname();
  const links = user?.role === "admin" ? ADMIN_LINKS : WORKER_LINKS;

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-[1500px] gap-6 px-4 py-5 lg:px-8">
      <aside className="sticky top-5 hidden h-[calc(100vh-2.5rem)] w-64 shrink-0 flex-col justify-between rounded-3xl border border-white/70 bg-white/80 p-5 shadow-[0_25px_60px_-45px_rgba(15,23,42,0.6)] backdrop-blur lg:flex">
        <div>
          <Brand />
          <nav className="mt-8 space-y-1.5">
            {links.map((link) => {
              const active = pathname === link.href || pathname.startsWith(`${link.href}/`);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={cn(
                    "flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-bold transition",
                    active
                      ? "bg-gradient-to-l from-brand-600 to-brand-500 text-white shadow-lg shadow-brand-500/25"
                      : "text-slate-600 hover:bg-slate-100",
                  )}
                >
                  <span className="text-base opacity-80">{link.icon}</span>
                  {link.label}
                </Link>
              );
            })}
          </nav>
        </div>
        <div className="rounded-2xl bg-slate-50 p-3">
          <p className="text-xs font-bold text-slate-700">{user?.name}</p>
          <p className="mt-0.5 text-[11px] text-slate-400">
            {user?.role === "admin" ? "مدیر پروژه" : "برچسب‌زن"}
          </p>
          <button
            onClick={() => void signOut()}
            className="mt-3 w-full rounded-xl bg-white px-3 py-1.5 text-[11px] font-bold text-slate-500 transition hover:text-rose-600"
          >
            خروج از حساب
          </button>
        </div>
      </aside>

      <main className="min-w-0 flex-1 pb-24 lg:pb-6">
        <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="mb-3 flex items-center justify-between lg:hidden">
              <Brand />
              <button
                onClick={() => void signOut()}
                className="rounded-xl bg-white px-3 py-2 text-xs font-bold text-slate-500 shadow-sm"
              >
                خروج
              </button>
            </div>
            <h1 className="text-2xl font-black tracking-tight text-slate-900 lg:text-3xl">{title}</h1>
            {subtitle ? <p className="mt-1.5 max-w-2xl text-sm leading-6 text-slate-500">{subtitle}</p> : null}
          </div>
          {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
        </header>
        <div className="animate-in">{children}</div>
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-20 flex border-t border-white/70 bg-white/90 p-2 backdrop-blur lg:hidden">
        {links.map((link) => {
          const active = pathname === link.href || pathname.startsWith(`${link.href}/`);
          return (
            <Link
              key={link.href}
              href={link.href}
              className={cn(
                "flex flex-1 flex-col items-center gap-1 rounded-2xl py-2 text-[11px] font-bold transition",
                active ? "bg-brand-50 text-brand-700" : "text-slate-500",
              )}
            >
              <span className="text-base">{link.icon}</span>
              {link.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
