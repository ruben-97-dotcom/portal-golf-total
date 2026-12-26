"use client";
import { useLayoutEffect, type RefObject } from "react";
import type { CourseScene } from "./scene";

/** Forteller 3D-bildet hvor mye linja øverst og panelet nederst dekker. `panel` tegnes på nytt når `key` endres. */
export function useCover(scene: CourseScene, bar: RefObject<HTMLElement | null>, panel: RefObject<HTMLElement | null>, key: string) {
  useLayoutEffect(() => {
    const measure = () => {
      const c = scene.canvas.getBoundingClientRect();
      // Er panelet borte et øyeblikk (en meny er åpen), ligger bildet i ro.
      if (bar.current) scene.setCover({ top: Math.max(bar.current.getBoundingClientRect().bottom - c.top, 0) });
      if (panel.current) scene.setCover({ bottom: Math.max(c.bottom - panel.current.getBoundingClientRect().top, 0) });
    };
    measure();
    const watch = new ResizeObserver(measure);
    for (const el of [scene.canvas, bar.current, panel.current]) if (el) watch.observe(el, { box: "border-box" });
    return () => watch.disconnect();
  }, [scene, bar, panel, key]);
}
