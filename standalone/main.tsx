/**
 * Inngangen til den statiske demosiden: /demo med appen tegnet direkte i telefonrammen.
 * På en smal skjerm (telefon) vises appen i full skjerm, uten ramme og panel.
 */
import { useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { DemoStage } from "@/components/demo/DemoStage";
import { getServices } from "@/lib/services";
import { ThemeSync } from "@/components/ui/ThemeSync";
import { memoryRouter, useHref } from "./navigation";
import { resolveRoute } from "./routes";

function App() {
  const href = useHref();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Ny side starter øverst, også inne i telefonrammen.
    ref.current?.closest(".ck-phone-scroll")?.scrollTo(0, 0);
    window.scrollTo(0, 0);
  }, [href]);
  return <div ref={ref}>{resolveRoute(href.split(/[?#]/)[0] || "/")}</div>;
}

const narrow = window.matchMedia("(max-width: 700px)").matches;
const first = getServices().clubs.list()[0]!.slug;
if (!narrow) memoryRouter.replace(`/${first}`);

createRoot(document.getElementById("root")!).render(
  <>
    <ThemeSync />
    {narrow ? <App /> : <DemoStage inline={{ render: () => <App />, navigate: (p) => memoryRouter.push(p) }} />}
  </>,
);
