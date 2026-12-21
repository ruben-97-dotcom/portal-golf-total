import type { NextConfig } from "next";

/**
 * To bygg av samme kode:
 *  - web (standard): alt, med værtjenesten, /demo og proxyen. Filene som bare gjelder web heter *.web.ts(x).
 *  - app (`npm run build:app`, CLUBKEY_APP=1): statiske filer i out/ som Capacitor pakker for iPhone og Android.
 */
const app = process.env.CLUBKEY_APP === "1";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  pageExtensions: app ? ["tsx", "ts"] : ["web.tsx", "web.ts", "tsx", "ts"],
  ...(app ? { output: "export" as const } : {}),
  // Lar telefonen på hjemmenettet laste dev-ressurser (HMR) fra maskinen din.
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*", "172.16.*.*", "*.local"],
};

export default nextConfig;
