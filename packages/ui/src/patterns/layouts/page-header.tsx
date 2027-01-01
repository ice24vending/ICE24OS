import type { ReactNode } from "react";

import { ButtonLink } from "../../components/base/button.js";
import { cx } from "../../components/base/shared.js";

export function RowIdentity({
  title,
  secondary,
  prefix,
}: {
  title: ReactNode;
  secondary: ReactNode;
  prefix?: ReactNode;
}) {
  return (
    <span className="ids-row-identity">
      {prefix}
      <strong>{title}</strong>
      <span>{secondary}</span>
    </span>
  );
}

export function OperationalHeader({
  children,
  indicators,
  compact = false,
}: {
  children: ReactNode;
  indicators?: ReactNode;
  compact?: boolean;
}) {
  return (
    <header className={cx("summary-hero", compact && "ids-page-header ids-operational-header")}>
      <div className="summary-heading">{children}</div>
      {indicators}
    </header>
  );
}

export interface PageHeaderProps {
  readonly operational?: boolean | undefined;
  readonly indicators?: ReactNode;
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
   * Section tabs follow the compact operational header and precede the standard header.
   */
  readonly navigation?: ReactNode;
  readonly className?: string | undefined;
}

/** Page title block shared by every layout (F6-09): the page's only `h1`. */
export function PageHeader({
  operational,
  indicators,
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
  const heading = (
    <>
      <div className="ids-page-header__text">
        {eyebrow && <p className="ids-page-header__eyebrow">{eyebrow}</p>}
        <h1 className="ids-page-header__title">{title}</h1>
        {description && <p className="ids-page-header__description">{description}</p>}
        {meta && <div className="ids-page-header__meta">{meta}</div>}
      </div>
      {actions && <div className="ids-page-header__actions">{actions}</div>}
    </>
  );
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
      {!operational && navigation && (
        <div className="ids-page-header__navigation">{navigation}</div>
      )}
      {operational ? (
        <OperationalHeader compact indicators={indicators}>
          {heading}
        </OperationalHeader>
      ) : (
        <header className={cx("ids-page-header", className)}>{heading}</header>
      )}
      {operational && navigation && <div className="ids-page-header__navigation">{navigation}</div>}
    </>
  );
}
