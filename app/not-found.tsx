import Link from "next/link";
import { getDictionary } from "@/lib/i18n";

export default function NotFound() {
  const t = getDictionary();
  return (
    <main className="mx-auto grid min-h-dvh max-w-md place-items-center px-6 text-center">
      <div>
        <p className="label">404</p>
        <Link href="/?velg=1" className="mt-4 inline-flex h-14 items-center rounded-full bg-ink px-6 font-semibold text-canvas">
          {t.picker.title}
        </Link>
      </div>
    </main>
  );
}
