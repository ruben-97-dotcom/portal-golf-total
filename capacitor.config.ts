import type { CapacitorConfig } from "@capacitor/cli";

/**
 * iPhone- og Android-appen: den samme appen som på web, pakket fra out/ (`npm run build:app`).
 * `appId` kan ikke endres etter første publisering i App Store og Google Play.
 */
const config: CapacitorConfig = {
  appId: "no.clubkey.app",
  appName: "Clubkey",
  webDir: "out",
  backgroundColor: "#0a0f0c",
  ios: { contentInset: "never" },
  // Lys tekst i statuslinja over den mørke appen.
  plugins: { SystemBars: { style: "DARK", initialViewportFitValueHint: "cover" } },
};

export default config;
