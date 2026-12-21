"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

import { getStoredUser, getToken } from "@/lib/api";
import { useI18n } from "@/lib/i18n";

export default function Home() {
  const router = useRouter();
  const { t } = useI18n();

  useEffect(() => {
    if (!getToken()) {
      router.replace("/login");
      return;
    }
    const user = getStoredUser();
    router.replace(user?.role === "annotator" ? "/work" : "/dashboard");
  }, [router]);

  return <div className="grid min-h-screen place-items-center text-sm text-slate-400">{t("common.redirecting")}</div>;
}
