import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { THEME_KEY } from "@/lib/services/mock/localPreferences";
import { homeScreen } from "@/lib/homeScreen";
import { ThemeSync } from "@/components/ui/ThemeSync";
import { PhoneOnDesktop } from "@/components/frame/PhoneOnDesktop";
import { phoneFrameScript } from "@/lib/phoneFrame";
import "./globals.css";

export const metadata: Metadata = {
  title: "Clubkey",
  description: "Nøkkelen til klubben: booking, butikk, kurs og banestatus fra golfklubben din.",
  applicationName: "Clubkey",
  manifest: "/manifest.webmanifest",
  icons: { icon: [{ url: "/ikoner/favicon.svg", type: "image/svg+xml" }, { url: "/ikoner/favicon-32.png", sizes: "32x32" }], apple: "/ikoner/apple-touch-icon.png" },
  appleWebApp: homeScreen("Clubkey"),
  formatDetection: { telephone: false, date: false, address: false, email: false },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  // Samme som --ck-bg: appen er mørk glass over bilde.
  themeColor: "#0a0f0c",
};

/**
 * Temavalget (clubkey.tema) settes før første maling. Designet («glass over flyfoto») har ett mørkt uttrykk, så
 * valget påvirker ikke fargene lenger; det beholdes i tjenestene til det eventuelt tas i bruk igjen.
 */
const themeScript = `try{var t=localStorage.getItem('${THEME_KEY}');if(t==='auto'){t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}else if(t!=='dark'){t='light'}document.documentElement.dataset.theme=t}catch(e){}`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="nb" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <script dangerouslySetInnerHTML={{ __html: phoneFrameScript }} />
      </head>
      <body>
        <ThemeSync />
        <PhoneOnDesktop>{children}</PhoneOnDesktop>
      </body>
    </html>
  );
}
