"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

import { getStoredUser, getToken } from "@/lib/api";

export default function Home() {
  const router = useRouter();

  useEffect(() => {
    if (!getToken()) {
      router.replace("/login");
      return;
    }
    const user = getStoredUser();
    router.replace(user?.role === "admin" ? "/dashboard" : "/work");
  }, [router]);

  return <div className="grid min-h-screen place-items-center text-sm text-slate-400">در حال انتقال…</div>;
}
