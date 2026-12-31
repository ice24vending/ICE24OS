import type { ReactNode } from "react";

import { Tabs, type TabItem } from "../../components/base/tabs.js";
import { Breadcrumbs, type BreadcrumbItem } from "../../components/base/navigation.js";
import { cx } from "../../components/base/shared.js";
import { PageHeader } from "./page-header.js";

export interface DetailLayoutProps {
  readonly operational?: boolean;
  readonly title: ReactNode;
  /** Folio or code of the record (ICE24-MTY-0001), shown above the title. */
  readonly identifier?: ReactNode;
  readonly description?: ReactNode;
  /** Status chips (machine triad, read-only indicator). */
  readonly statuses?: ReactNode;
  /** Actions the viewer may take; omit the ones the permission does not allow. */
  readonly actions?: ReactNode;
  readonly banner?: ReactNode;
  /** Main summary, always visible above the tabs. */
  readonly summary?: ReactNode;
  readonly tabs?: readonly TabItem[];
  /** History/audit of the record: always the last tab (UI_UX §11.4). */
  readonly history?: ReactNode;
  /** Side panel for metadata and next events; stacks under the content below 1024 px. */
  readonly aside?: ReactNode;
  /** A global state (SystemState) that replaces summary, tabs and aside. */
  readonly status?: ReactNode;
  readonly tabsLabel?: string;
  /** Tab open at first, for links to one section; the first tab when missing or unknown. */
  readonly defaultTab?: string | undefined;
  /** «Regresar» to where the viewer came from (F6-11); see PageHeader. */
  readonly backHref?: string | undefined;
  readonly backLabel?: string | undefined;
  readonly backLink?: ReactNode;
  /** Section tabs above the title; see PageHeader. */
  readonly navigation?: ReactNode;
  readonly breadcrumbs?: readonly BreadcrumbItem[] | undefined;
  readonly className?: string | undefined;
}

/** Detail page (F6-09, UI_UX §11.4): identity and states, actions, summary, tabs, history. */
export function DetailLayout({
  title,
  identifier,
  description,
  statuses,
  actions,
  banner,
  summary,
  tabs = [],
  history,
  aside,
  status,
  tabsLabel = "Secciones del registro",
  defaultTab,
  backHref,
  backLabel,
  backLink,
  operational,
  navigation,
  breadcrumbs,
  className,
}: DetailLayoutProps) {
  const items: TabItem[] = history
    ? [...tabs, { id: "historial", label: "Historial", icon: "clock", content: history }]
    : [...tabs];
  return (
    <div className={cx("ids-layout ids-detail-layout", className)}>
      {breadcrumbs && (
        <Breadcrumbs
          items={breadcrumbs}
          // Compact navigation (UXD-20): on mobile the crumbs collapse to a back link, which would
          // repeat the explicit «Volver a …»; only that one stays.
          className={cx((backHref || backLink) && "ids-detail-layout__crumbs--with-back")}
        />
      )}
      <PageHeader
        operational={operational}
        eyebrow={identifier}
        title={title}
        description={description}
        meta={statuses}
        actions={actions}
        backHref={backHref}
        backLabel={backLabel}
        backLink={backLink}
        navigation={navigation}
      />
      {banner}
      {status ?? (
        <div
          className={cx(
            "ids-detail-layout__body",
            aside !== undefined && "ids-detail-layout__body--aside",
          )}
        >
          <div className="ids-detail-layout__main">
            {summary && (
              <section aria-label="Resumen" className="ids-detail-layout__summary">
                {summary}
              </section>
            )}
            {items.length > 0 && (
              <Tabs
                label={tabsLabel}
                items={items}
                defaultValue={(items.find((item) => item.id === defaultTab) ?? items[0])!.id}
              />
            )}
          </div>
          {aside && (
            <aside aria-label="Datos del registro" className="ids-detail-layout__aside">
              {aside}
            </aside>
          )}
        </div>
      )}
    </div>
  );
}
