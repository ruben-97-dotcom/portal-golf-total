"use client";
import type { ModuleId } from "@/lib/domain/types";
import { useT } from "@/lib/i18n/useT";
import { ComingSoon } from "./ComingSoon";
import { PageHeader } from "./PageHeader";

export function ModulePlaceholder({ module, phase }: { module: ModuleId; phase: number }) {
  const t = useT();
  return (
    <>
      <PageHeader title={t.modules[module].title} sub={t.modules[module].sub} />
      <ComingSoon phase={phase} />
    </>
  );
}
