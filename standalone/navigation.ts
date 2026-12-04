/**
 * Erstatter `next/navigation` i den statiske demosiden (scripts/build-demo-page.mjs), som i golfbilskjermen.
 * En enkel ruter i minnet: siden kjører i en ramme der adressen ikke kan endres.
 */
import { useSyncExternalStore } from "react";

let stack: string[] = ["/"];
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export const memoryRouter = {
  get href() {
    return stack[stack.length - 1]!;
  },
  push(href: string) {
    stack = [...stack, href];
    emit();
  },
  replace(href: string) {
    stack = [...stack.slice(0, -1), href];
    emit();
  },
  back() {
    if (stack.length > 1) stack = stack.slice(0, -1);
    emit();
  },
  subscribe(l: () => void) {
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  },
};

const pathOf = (href: string) => href.split(/[?#]/)[0] || "/";

export function useHref(): string {
  return useSyncExternalStore(memoryRouter.subscribe, () => memoryRouter.href, () => memoryRouter.href);
}

export function usePathname(): string {
  return pathOf(useHref());
}

export function useSearchParams(): URLSearchParams {
  const href = useHref();
  const q = href.includes("?") ? href.slice(href.indexOf("?") + 1).split("#")[0] : "";
  return new URLSearchParams(q);
}

export function useRouter() {
  return {
    push: (href: string) => memoryRouter.push(href),
    replace: (href: string) => memoryRouter.replace(href),
    back: () => memoryRouter.back(),
    prefetch: () => {},
    refresh: () => {},
    forward: () => {},
  };
}

export function notFound(): never {
  throw new Error("notFound");
}
