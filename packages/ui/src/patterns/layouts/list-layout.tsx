"use client";

import { useId, useState, useSyncExternalStore, type ReactNode } from "react";

import { Button } from "../../components/base/button.js";
import { cx } from "../../components/base/shared.js";
import { PageHeader } from "./page-header.js";

const noChanges = () => () => undefined;
const clientReady = () => true;
const serverReady = () => false;

export interface ListLayoutProps {
  readonly title: ReactNode;
  readonly eyebrow?: ReactNode;
  readonly description?: ReactNode;
  readonly actions?: ReactNode;
  /** Section tabs above the title; see PageHeader. */
  readonly navigation?: ReactNode;
  /** Two to five metrics above the filters (UI_UX §11.3). */
  readonly summary?: ReactNode;
  /** Filter fields; on mobile they fold behind a «Filtros» button (UI_UX §16.3). */
  readonly filters?: ReactNode;
  /** Active filters, shown on the mobile button so a hidden filter is never forgotten. */
  readonly activeFilters?: number;
  /** Notices that keep the content visible (read-only indicator, conflict feedback). */
  readonly banner?: ReactNode;
  /** A global state (SystemState) that replaces the content; header and filters stay. */
  readonly status?: ReactNode;
  /** The list itself: a responsive Table (cards below 768 px). */
  readonly children?: ReactNode;
  /** Usually the base `Pagination` (numbers hide on mobile). */
  readonly pagination?: ReactNode;
  readonly className?: string | undefined;
}

export interface FilterPanelProps {
  /** Filter fields; each screen keeps its own form, URL and apply rule. */
  readonly children: ReactNode;
  /** Active filters, shown on the mobile button so a hidden filter is never forgotten. */
  readonly activeFilters?: number;
  readonly label?: string;
  readonly className?: string | undefined;
}

/**
 * Filters visible from 768 px and folded behind a «Filtros» button below it (UI_UX §16.3,
 * UXD-15). The button carries the active count and `aria-expanded`; fields stay one named group.
 */
export function FilterPanel({
  children,
  activeFilters = 0,
  label = "Filtros",
  className,
}: FilterPanelProps) {
  const filtersId = useId();
  const [open, setOpen] = useState(false);
  const hydrated = useSyncExternalStore(noChanges, clientReady, serverReady);
  return (
    <div className={cx("ids-list-layout__filters", className)} data-open={open || undefined}>
      <Button
        variant="secondary"
        icon="search"
        className="ids-list-layout__filters-toggle"
        aria-expanded={open}
        aria-controls={filtersId}
        disabled={!hydrated}
        onClick={() => setOpen((value) => !value)}
      >
        {activeFilters > 0 ? `${label} (${activeFilters})` : label}
      </Button>
      <div
        id={filtersId}
        role="group"
        aria-label={label}
        className="ids-list-layout__filter-fields"
      >
        {children}
      </div>
    </div>
  );
}

/** List page (F6-09, UI_UX §11.3): header, actions, filters, table → cards, pagination. */
export function ListLayout({
  title,
  eyebrow,
  description,
  actions,
  navigation,
  summary,
  filters,
  activeFilters = 0,
  banner,
  status,
  children,
  pagination,
  className,
}: ListLayoutProps) {
  return (
    <div className={cx("ids-layout ids-list-layout", className)}>
      <PageHeader
        title={title}
        eyebrow={eyebrow}
        description={description}
        actions={actions}
        navigation={navigation}
      />
      {summary && <div className="ids-list-layout__summary">{summary}</div>}
      {filters && <FilterPanel activeFilters={activeFilters}>{filters}</FilterPanel>}
      {banner}
      {status ?? (
        <>
          {children}
          {pagination}
        </>
      )}
    </div>
  );
}
