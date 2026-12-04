/** Erstatter `next/link` i den statiske demosiden. */
import type { AnchorHTMLAttributes, ReactNode } from "react";
import { memoryRouter } from "./navigation";

type Props = AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; replace?: boolean; children?: ReactNode; prefetch?: boolean };

export default function Link({ href, replace, children, onClick, prefetch: _prefetch, ...rest }: Props) {
  return (
    <a
      {...rest}
      href={href}
      onClick={(e) => {
        onClick?.(e);
        e.preventDefault();
        if (replace) memoryRouter.replace(href);
        else memoryRouter.push(href);
      }}
    >
      {children}
    </a>
  );
}
