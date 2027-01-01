"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

import { cx } from "./shared.js";
import { Icon, type IconName } from "./icon.js";

// Scroll only the bar. Opening a deep link must not move the page vertically.
function useCurrentOption<T extends HTMLElement>(current: string | undefined) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const bar = ref.current;
    const option = bar?.querySelector<HTMLElement>(
      "[aria-selected=true], [aria-current=page], [aria-pressed=true]",
    );
    if (!bar || !option) return;
    let automatic = bar.scrollLeft;
    let manual = false;
    const limit = () => Math.max(0, bar.scrollWidth - bar.clientWidth);
    const trackScroll = () => {
      // The browser clamps our previous offset when the available space grows.
      // scrollLeft can be fractional at zoom levels where the two widths round to integers.
      if (Math.abs(bar.scrollLeft - Math.min(automatic, limit())) > 1) manual = true;
    };
    const reveal = () => {
      if (manual) return;
      const bounds = bar.getBoundingClientRect();
      const item = option.getBoundingClientRect();
      // Measure from the unscrolled start, even after a narrower layout centered the item.
      const start = item.left - bounds.left - bar.clientLeft + bar.scrollLeft;
      const centered = start - (bar.clientWidth - item.width) / 2;
      bar.scrollLeft = start + item.width <= bar.clientWidth ? 0 : Math.min(centered, limit());
      automatic = bar.scrollLeft;
    };
    reveal();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(reveal);
    observer.observe(bar);
    // A font change can move the active item by resizing only its siblings.
    for (const child of bar.children) observer.observe(child);
    bar.addEventListener("scroll", trackScroll);
    return () => {
      observer.disconnect();
      bar.removeEventListener("scroll", trackScroll);
    };
  }, [current]);
  return ref;
}

/** Route navigation styled as tabs: links retain native keyboard and browser behavior. */
export type NavigationTabItem = {
  readonly label: string;
  readonly icon: IconName;
  readonly current?: boolean;
} & (
  | { readonly href: string; readonly onSelect?: never }
  /** A sibling view the page swaps in place (no route): a toggle button with `aria-pressed`. */
  | { readonly id: string; readonly onSelect: () => void; readonly href?: never }
);

export function NavigationTabs({
  label,
  items,
  className,
}: {
  label: string;
  items: readonly NavigationTabItem[];
  className?: string | undefined;
}) {
  const current = items.find((item) => item.current);
  const ref = useCurrentOption<HTMLElement>(current?.href ?? current?.id);
  return (
    <nav ref={ref} aria-label={label} className={cx("ids-navigation-tabs", className)}>
      {items.map((item) =>
        item.href !== undefined ? (
          <a key={item.href} href={item.href} aria-current={item.current ? "page" : undefined}>
            <Icon name={item.icon} />
            <span>{item.label}</span>
          </a>
        ) : (
          <button
            key={item.id}
            type="button"
            aria-pressed={Boolean(item.current)}
            onClick={item.onSelect}
          >
            <Icon name={item.icon} />
            <span>{item.label}</span>
          </button>
        ),
      )}
    </nav>
  );
}

export interface TabItem {
  readonly id: string;
  readonly label: ReactNode;
  readonly icon?: IconName;
  readonly content: ReactNode;
  readonly disabled?: boolean;
  /** Count or StatusTag next to the label. */
  readonly badge?: ReactNode;
}

export interface TabsProps {
  /** Accessible name of the tab list ("Secciones de la máquina"). */
  readonly label: string;
  readonly items: readonly TabItem[];
  readonly value?: string | undefined;
  readonly defaultValue?: string | undefined;
  readonly onChange?: (id: string) => void;
  /**
   * `automatic` selects on arrow keys; `manual` only moves focus and selects with Enter or Space
   * (use it when showing a panel is slow).
   */
  readonly activation?: "automatic" | "manual";
  readonly className?: string;
}

/**
 * Tabs for domains inside one entity, not for global navigation (UI_UX §10.1). WAI-ARIA APG:
 * one tab stop, arrow keys, Home and End move between tabs and Tab moves into the panel.
 */
export function Tabs({
  label,
  items,
  value,
  defaultValue,
  onChange,
  activation = "automatic",
  className,
}: TabsProps) {
  const prefix = useId();
  const enabled = items.filter((item) => !item.disabled);
  const [uncontrolled, setUncontrolled] = useState(defaultValue ?? enabled[0]?.id);
  const selected = value ?? uncontrolled;
  const list = useCurrentOption<HTMLDivElement>(selected);
  const refs = useRef(new Map<string, HTMLButtonElement>());
  const select = (id: string) => {
    if (value === undefined) setUncontrolled(id);
    if (id !== selected) onChange?.(id);
  };
  const keyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const focused = enabled.findIndex((item) => refs.current.get(item.id) === event.target);
    if (focused < 0) return;
    const last = enabled.length - 1;
    const target =
      event.key === "ArrowRight"
        ? focused === last
          ? 0
          : focused + 1
        : event.key === "ArrowLeft"
          ? focused === 0
            ? last
            : focused - 1
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? last
              : -1;
    const item = enabled[target];
    if (!item) return;
    event.preventDefault();
    refs.current.get(item.id)?.focus();
    if (activation === "automatic") select(item.id);
  };
  return (
    <div className={cx("ids-tabs", className)}>
      <div
        ref={list}
        role="tablist"
        aria-label={label}
        className="ids-tabs__list"
        onKeyDown={keyDown}
      >
        {items.map((item) => (
          <button
            key={item.id}
            ref={(node) => {
              if (node) refs.current.set(item.id, node);
              else refs.current.delete(item.id);
            }}
            type="button"
            role="tab"
            id={`${prefix}-tab-${item.id}`}
            className="ids-tabs__tab"
            aria-selected={item.id === selected}
            aria-controls={`${prefix}-panel-${item.id}`}
            aria-disabled={item.disabled || undefined}
            tabIndex={item.id === selected ? 0 : -1}
            onClick={() => {
              if (!item.disabled) select(item.id);
            }}
          >
            {item.icon && <Icon name={item.icon} />}
            {item.label}
            {item.badge}
          </button>
        ))}
      </div>
      {items.map((item) => (
        <div
          key={item.id}
          role="tabpanel"
          id={`${prefix}-panel-${item.id}`}
          aria-labelledby={`${prefix}-tab-${item.id}`}
          className="ids-tabs__panel"
          tabIndex={0}
          hidden={item.id !== selected}
        >
          {item.id === selected && item.content}
        </div>
      ))}
    </div>
  );
}
