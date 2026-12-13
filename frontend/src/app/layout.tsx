import type { Metadata } from "next";
import "./globals.css";

import { AuthProvider } from "@/lib/auth";

export const metadata: Metadata = {
  title: "لیبلر | سامانهٔ برچسب‌زنی",
  description: "ابزار مدیریت پروژه‌های برچسب‌زنی داده و سنجش توافق برچسب‌زنندگان",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fa" dir="rtl">
      <body className="min-h-screen">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
