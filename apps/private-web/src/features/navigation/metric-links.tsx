"use client";

import Link from "next/link";
import { KpiCard, Icon, type IconName, type StatusTone } from "@ice24/ui";

export interface MetricLink {
  id: string;
  label: string;
  accent?: { icon: IconName; tone: StatusTone | "brand" };
  /** «—» while the total is unknown; never a guessed zero. */
  value: number | null | undefined;
  current: boolean;
  /** Filters that list exactly the counted records; the current total removes them instead. */
  href: string;
  onSelect?: () => void;
}

/** Totals above a list. Each one filters the list to what it counts (UXD-29). */
export function MetricLinks({
  label,
  items,
  loading = false,
  urgentId,
  action,
  onSelect,
}: {
  label: string;
  items: readonly MetricLink[];
  loading?: boolean;
  urgentId?: string;
  /** Name of the link for assistive technology, e.g. «Ver tickets». */
  action: string;
  /** One handler for every total, instead of one per item. */
  onSelect?: (id: string) => void;
}) {
  return (
    <section aria-label={label} className={urgentId ? "summary-kpis" : "metric-links"}>
      {items.map((item) => (
        <Link
          key={item.id}
          href={item.href}
          scroll={false}
          replace
          onClick={(event) => {
            if (
              event.defaultPrevented ||
              event.button !== 0 ||
              event.metaKey ||
              event.ctrlKey ||
              event.altKey ||
              event.shiftKey
            )
              return;
            event.preventDefault();
            item.onSelect?.();
            onSelect?.(item.id);
          }}
          aria-label={
            urgentId
              ? [
                  item.label,
                  loading ? "…" : (item.value ?? "—"),
                  item.current ? "Quitar filtro" : action,
                ].join(" ")
              : undefined
          }
          aria-current={item.current ? "true" : undefined}
          className={urgentId ? "ids-kpi-link" : "metric-links__item"}
        >
          {urgentId ? (
            <KpiCard
              label={item.label}
              period={item.current ? "Quitar filtro" : action}
              value={<strong>{loading ? "…" : (item.value ?? "—")}</strong>}
              className={
                !loading && item.id === urgentId && (item.value ?? 0) > 0
                  ? "summary-urgent"
                  : undefined
              }
            />
          ) : (
            <>
              <span>
                {item.label}
                {item.accent && (
                  <span className={`ids-card__icon ids-card__icon--${item.accent.tone}`}>
                    <Icon name={item.accent.icon} size={16} />
                  </span>
                )}
              </span>
              <strong>{loading ? "…" : (item.value ?? "—")}</strong>
              <span className="metric-links__action">
                <span className={item.current ? undefined : "ids-visually-hidden"}>
                  {item.current ? "Quitar filtro" : action}
                </span>
                <Icon name={item.current ? "close" : "chevron-right"} size={20} />
              </span>
            </>
          )}
          {urgentId && (
            <span className="operational-metric-action">
              <Icon name={item.current ? "close" : "chevron-right"} size={16} />
            </span>
          )}
        </Link>
      ))}
    </section>
  );
}

/** The same list with some filters changed, for the link of a total. */
export function filteredHref(
  pathname: string,
  params: URLSearchParams | string,
  values: Record<string, string>,
) {
  const next = new URLSearchParams(params);
  next.delete("cursor");
  next.delete("volverA");
  for (const [key, value] of Object.entries(values))
    if (value) next.set(key, value);
    else next.delete(key);
  return next.size ? `${pathname}?${next}` : pathname;
}
