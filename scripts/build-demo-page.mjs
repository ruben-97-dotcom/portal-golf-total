// Bygger demoen som ÉN selvstendig HTML-fil (JS, CSS, fonter og logoer innebygd), slik at den kan deles som en
// lenke uten server (som golfbilskjermen). Next-appen er produktet; dette er bare en innpakning for å vise demoen.
//   npm run build:demo-page   →   out-demo/index.html
import { build } from "esbuild";
import postcss from "postcss";
import tailwind from "@tailwindcss/postcss";
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { extname, join, relative } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname;
const OUT = join(ROOT, "out-demo");
mkdirSync(OUT, { recursive: true });

const MIME = { ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".woff2": "font/woff2" };
const dataUri = (p) => `data:${MIME[extname(p)]};base64,${readFileSync(join(ROOT, "public", p)).toString("base64")}`;
const noCloseScript = (s) => s.replace(/<\/script/gi, "<\\/script");

// 1) CSS (Tailwind) med fontene innebygd
const cssPath = join(ROOT, "app/globals.css");
let css = (await postcss([tailwind({ base: ROOT })]).process(readFileSync(cssPath, "utf8"), { from: cssPath })).css;
css = css.replace(/url\("(\/fonts\/[^"]+)"\)/g, (_, p) => `url("${dataUri(p)}")`);

// 2) Logoer og bilder (klubbene, Clubkey og SafeGolf)
const files = (dir) => readdirSync(join(ROOT, "public", dir)).flatMap((f) => {
  const p = `${dir}/${f}`;
  return statSync(join(ROOT, "public", p)).isDirectory() ? files(p) : MIME[extname(f)] ? [p] : [];
});
const assets = Object.fromEntries([...files("/klubber"), ...files("/brand"), ...files("/varer"), "/bane3d/haugaland/kort.webp"].map((p) => [p, dataUri(p)]));

// 3) Appen
const shims = {
  name: "next-shims",
  setup(b) {
    b.onResolve({ filter: /^next\/navigation$/ }, () => ({ path: join(ROOT, "standalone/navigation.ts") }));
    b.onResolve({ filter: /^next\/link$/ }, () => ({ path: join(ROOT, "standalone/link.tsx") }));
    // 3D-øvelsene og kameratreneren trenger data fra portalen, og er ikke med i demofilen.
    b.onResolve({ filter: /^(\.\/stage|@\/lib\/coach\/pose)$/ }, () => ({ path: "empty-js", namespace: "empty" }));
    b.onResolve({ filter: /\.css$/ }, () => ({ path: "empty-css", namespace: "empty" }));
    b.onLoad({ filter: /.*/, namespace: "empty" }, () => ({ contents: "", loader: "js" }));
  },
};
const result = await build({
  entryPoints: [join(ROOT, "standalone/main.tsx")],
  bundle: true,
  minify: true,
  format: "iife",
  target: ["es2020", "safari15"],
  jsx: "automatic",
  write: false,
  logLevel: "error",
  tsconfig: join(ROOT, "tsconfig.json"),
  plugins: [shims],
  define: {
    "process.env.NODE_ENV": '"production"',
    "process.env.NEXT_PUBLIC_DEMO_MODE": '"true"',
    "process.env.NEXT_PUBLIC_WEATHER_DEMO": '"true"',
    "process.env.NEXT_PUBLIC_API_BASE": '""',
    "process.env.NEXT_PUBLIC_SYNTRIQ_URL": '""',
    "process.env.NEXT_PUBLIC_SYNTRIQ_KEY": '""',
    "process.env.NEXT_PUBLIC_SUPABASE_URL": '""',
    "process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY": '""',
  },
});
const js = result.outputFiles[0].text;

const themeScript = `try{var t=localStorage.getItem('clubkey.tema');if(t==='auto'){t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}else if(t!=='dark'){t='light'}document.documentElement.dataset.theme=t}catch(e){}`;
const html = `<!DOCTYPE html>
<html lang="nb">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Clubkey demo</title>
<script>${themeScript}</script>
<style>${css}
/* Inne i telefonrammen er «skjermen» boksen, ikke vinduet. */
.ck-phone .min-h-dvh{min-height:100%}
.ck-phone [class*="min-h-[calc(100dvh"]{min-height:100%}
</style>
</head>
<body>
<div id="root"></div>
<script>window.__CK_ASSETS__=${noCloseScript(JSON.stringify(assets))};</script>
<script>${noCloseScript(js)}</script>
</body>
</html>
`;
writeFileSync(join(OUT, "index.html"), html);
const kb = (n) => Math.round(n / 1024);
console.log(`${relative(ROOT, join(OUT, "index.html"))}: ${kb(html.length)} kB (app ${kb(js.length)} kB, css ${kb(css.length)} kB, logoer ${kb(JSON.stringify(assets).length)} kB)`);
