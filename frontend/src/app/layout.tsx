import type { Metadata } from "next";
import "./globals.css";

import { AuthProvider } from "@/lib/auth";
import { I18nProvider } from "@/lib/i18n";

const LOCALE_SCRIPT = `try{var l=localStorage.getItem("labeler_locale");if(l!=="fa"&&l!=="en"){l=(navigator.language||"").toLowerCase().indexOf("fa")===0?"fa":"en"}document.documentElement.lang=l;document.documentElement.dir=l==="fa"?"rtl":"ltr"}catch(e){}`;

export const metadata: Metadata = {
  title: "Labeler",
  description: "Bilingual data labeling tool for annotator agreement and balanced exports.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fa" dir="rtl" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: LOCALE_SCRIPT }} />
      </head>
      <body className="min-h-screen">
        <I18nProvider>
          <AuthProvider>{children}</AuthProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
