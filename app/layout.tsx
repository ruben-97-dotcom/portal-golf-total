import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { THEME_KEY } from "@/lib/services/mock/localPreferences";
import { ThemeSync } from "@/components/ui/ThemeSync";
import "./globals.css";

export const metadata: Metadata = {
  title: "Clubkey",
  description: "Nøkkelen til klubben: booking, butikk, kurs og banestatus fra golfklubben din.",
  applicationName: "Clubkey",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Clubkey", statusBarStyle: "default" },
  formatDetection: { telephone: false, date: false, address: false, email: false },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#111214" },
  ],
};

/** Temaet settes før første maling. Mørkt er standard; lyst og «som telefonen» må velges i Meg. */
const themeScript = `try{var t=localStorage.getItem('${THEME_KEY}');if(t==='auto'){t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}else if(t!=='dark'){t='light'}document.documentElement.dataset.theme=t}catch(e){}`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="nb" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <ThemeSync />
        {children}
      </body>
    </html>
  );
}
