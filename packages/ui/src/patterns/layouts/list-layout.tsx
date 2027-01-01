"use client";

import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";

import { Button } from "../../components/base/button.js";
import { cx, FOCUSABLE } from "../../components/base/shared.js";
import { PageHeader } from "./page-header.js";

const noChanges = () => () => undefined;
const clientReady = () => true;
const serverReady = () => false;

export interface FilterChip {
  readonly id: string;
  /** Complete readable label, e.g. «Estado: Abierta». */
  readonly label: string;
  readonly onRemove: () => void;
}

export interface ListLayoutProps {
  readonly operational?: boolean;
  readonly title: ReactNode;
  readonly eyebrow?: ReactNode;
  readonly description?: ReactNode;
  readonly actions?: ReactNode;
  /** Section tabs above the title; see PageHeader. */
  readonly navigation?: ReactNode;
  /** Two to five metrics (UI_UX §11.3). */
  readonly summary?: ReactNode;
  /** Put search first when the metrics themselves filter the results. */
  readonly filtersFirst?: boolean;
  /** Filter fields; on mobile they fold behind a «Filtros» button (UI_UX §16.3). */
  readonly filters?: ReactNode;
  /** Active filters, shown on the mobile button so a hidden filter is never forgotten. */
  readonly activeFilters?: number;
  /** Applied filters remain visible even when the fields are folded on mobile. */
  readonly filterChips?: readonly FilterChip[] | undefined;
  readonly onClearFilters?: (() => void) | undefined;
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
  /** When provided, its length is the active count, including an empty array. */
  readonly chips?: readonly FilterChip[] | undefined;
  readonly onClear?: (() => void) | undefined;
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
  chips,
  onClear,
  label = "Filtros",
  className,
}: FilterPanelProps) {
  const filtersId = useId();
  const [open, setOpen] = useState(false);
  const hydrated = useSyncExternalStore(noChanges, clientReady, serverReady);
  const panel = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const chipButtons = useRef(new Map<string, HTMLButtonElement>());
  const focusAfterRemoval = useRef<{
    id: string | null;
    index: number;
    opener: HTMLElement;
  } | null>(null);
  const count = chips?.length ?? activeFilters;

  useLayoutEffect(() => {
    const intent = focusAfterRemoval.current;
    if (!intent || (intent.id !== null && chips?.some((chip) => chip.id === intent.id))) return;
    if (intent.id === null && chips?.length) return;
    focusAfterRemoval.current = null;
    // A request may finish after the person has moved on to another control.
    if (document.activeElement !== document.body && document.activeElement !== intent.opener)
      return;
    const next = chips?.[intent.index] ?? chips?.at(-1);
    const nextButton = next && chipButtons.current.get(next.id);
    if (nextButton) {
      nextButton.focus();
      return;
    }
    const visible = (element: HTMLElement) => {
      for (let current: HTMLElement | null = element; current; current = current.parentElement) {
        const style = getComputedStyle(current);
        if (current.hidden || style.display === "none" || style.visibility === "hidden")
          return false;
      }
      return true;
    };
    const fallback =
      toggle.current && visible(toggle.current)
        ? toggle.current
        : [...(panel.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])].find(visible);
    fallback?.focus();
  }, [chips]);
  return (
    <div
      ref={panel}
      className={cx("ids-list-layout__filters", className)}
      data-open={open || undefined}
    >
      <Button
        ref={toggle}
        variant="secondary"
        icon="search"
        className="ids-list-layout__filters-toggle"
        aria-expanded={open}
        aria-controls={filtersId}
        disabled={!hydrated}
        onClick={() => setOpen((value) => !value)}
      >
        {count > 0 ? `${label} (${count})` : label}
      </Button>
      <div
        id={filtersId}
        role="group"
        aria-label={label}
        className="ids-list-layout__filter-fields"
      >
        {children}
      </div>
      {chips && chips.length > 0 && (
        <div className="ids-list-layout__applied-filters" role="group" aria-label="Filtros activos">
          <ul className="ids-list-layout__filter-chips">
            {chips.map((chip, index) => (
              <li key={chip.id}>
                <Button
                  ref={(element) => {
                    if (element) chipButtons.current.set(chip.id, element);
                    else chipButtons.current.delete(chip.id);
                  }}
                  variant="secondary"
                  size="sm"
                  icon="close"
                  iconPosition="end"
                  className="ids-list-layout__filter-chip"
                  aria-label={`Quitar ${chip.label}`}
                  onClick={(event) => {
                    focusAfterRemoval.current = { id: chip.id, index, opener: event.currentTarget };
                    chip.onRemove();
                  }}
                >
                  {chip.label}
                </Button>
              </li>
            ))}
          </ul>
          {onClear && (
            <Button
              variant="tertiary"
              size="sm"
              onClick={(event) => {
                focusAfterRemoval.current = { id: null, index: 0, opener: event.currentTarget };
                onClear();
              }}
            >
              Limpiar filtros
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

export interface MoreFiltersProps {
  /** Secondary fields; the frequent ones stay outside. */
  readonly children: ReactNode;
  /** Applied secondary filters, so a folded one is never forgotten. */
  readonly active?: number;
}

/** The fields remain mounted so a folded filter keeps its value and validation. */
export function MoreFilters({ children, active = 0 }: MoreFiltersProps) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const hydrated = useSyncExternalStore(noChanges, clientReady, serverReady);
  return (
    <>
      <Button
        variant="secondary"
        icon={open ? "chevron-up" : "chevron-down"}
        iconPosition="end"
        className="ids-more-filters__toggle"
        aria-expanded={open}
        aria-controls={id}
        disabled={!hydrated}
        onClick={() => setOpen((value) => !value)}
      >
        {active > 0 ? `Más filtros (${active})` : "Más filtros"}
      </Button>
      <div id={id} className="ids-more-filters" data-open={open || undefined}>
        {children}
      </div>
    </>
  );
}

/** Keep a date pair together without taking over the host's date fields or range validation. */
export function FilterRange({
  children,
  label = "Rango de fechas",
}: {
  readonly children: ReactNode;
  readonly label?: string;
}) {
  return (
    <div role="group" aria-label={label} className="ids-filter-range">
      {children}
    </div>
  );
}

/** List page (F6-09, UI_UX §11.3): header, actions, filters, table → cards, pagination. */
export function ListLayout({
  title,
  eyebrow,
  description,
  actions,
  operational,
  navigation,
  summary,
  filtersFirst = false,
  filters,
  activeFilters = 0,
  filterChips,
  onClearFilters,
  banner,
  status,
  children,
  pagination,
  className,
}: ListLayoutProps) {
  const metrics = !operational && summary && (
    <div className="ids-list-layout__summary">{summary}</div>
  );
  return (
    <div className={cx("ids-layout ids-list-layout", className)}>
      <PageHeader
        operational={operational}
        indicators={operational && summary}
        title={title}
        eyebrow={eyebrow}
        description={description}
        actions={actions}
        navigation={navigation}
      />
      {!filtersFirst && metrics}
      {filters && (
        <FilterPanel activeFilters={activeFilters} chips={filterChips} onClear={onClearFilters}>
          {filters}
        </FilterPanel>
      )}
      {filtersFirst && metrics}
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
