import type { HTMLAttributes } from "react";

import { cx } from "../../components/base/shared.js";

export interface PageWidthProps extends HTMLAttributes<HTMLElement> {
  readonly as?: "div" | "main" | "p" | "section";
  readonly variant?: "full" | "reading";
}

/** One centered frame; readable children keep the same left edge and a shorter line length. */
export function PageWidth({
  as: Element = "div",
  variant = "full",
  className,
  children,
  ...props
}: PageWidthProps) {
  return (
    <Element {...props} className={cx("ids-page-width", `ids-page-width--${variant}`, className)}>
      {children}
    </Element>
  );
}
