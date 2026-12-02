import type { ReactNode } from "react";

import { ButtonLink } from "../../components/base/button.js";
import { cx } from "../../components/base/shared.js";

export interface PageHeaderProps {
  readonly title: ReactNode;
  /** Small line above the title (module, folio). */
  readonly eyebrow?: ReactNode;
  readonly description?: ReactNode;
  /** Status chips or the read-only indicator, under the title. */
  readonly meta?: ReactNode;
  /** Page actions, primary last (UI_UX §11.1). */
  readonly actions?: ReactNode;
  /** Origin to go back to (F6-11): the list with its filters and page, from the URL. */
  readonly backHref?: string | undefined;
  /** Override the return link when the host router also restores the originating row's focus. */
  readonly backLink?: ReactNode;
  readonly backLabel?: string | undefined;
  /**
   * Section tabs (NavigationTabs) shared by sibling screens. They sit above the title so they keep
   * the same place when the title, description or actions of the active screen change (UXD-15).
   */
  readonly navigation?: ReactNode;
  readonly className?: string | undefined;
}

/** Page title block shared by every layout (F6-09): the page's only `h1`. */
export function PageHeader({
  title,
  eyebrow,
  description,
  meta,
  actions,
  backHref,
  backLink,
  backLabel = "Regresar",
  navigation,
  className,
}: PageHeaderProps) {
  // Above the header, not inside its flex row: the layout grid stacks it over the title.
  return (
    <>
      {backLink ??
        (backHref && (
          <ButtonLink
            href={backHref}
            variant="tertiary"
            size="sm"
            icon="chevron-left"
            className="ids-page-header__back"
          >
            {backLabel}
          </ButtonLink>
        ))}
      {navigation && <div className="ids-page-header__navigation">{navigation}</div>}
      <header className={cx("ids-page-header", className)}>
        <div className="ids-page-header__text">
          {eyebrow && <p className="ids-page-header__eyebrow">{eyebrow}</p>}
          <h1 className="ids-page-header__title">{title}</h1>
          {description && <p className="ids-page-header__description">{description}</p>}
          {meta && <div className="ids-page-header__meta">{meta}</div>}
        </div>
        {actions && <div className="ids-page-header__actions">{actions}</div>}
      </header>
    </>
  );
}
