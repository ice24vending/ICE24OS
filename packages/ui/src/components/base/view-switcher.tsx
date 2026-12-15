"use client";

import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";

import { Radio, RadioGroup } from "./choice.js";
import { LiveRegion } from "./live-region.js";
import { cx } from "./shared.js";

export interface SegmentedOption<Value extends string> {
  readonly value: Value;
  readonly label: string;
}

export interface SegmentedControlProps<Value extends string> {
  /** Visible legend of the group («Vista de máquinas», «Tipo de historial»). */
  readonly label: string;
  readonly options: readonly SegmentedOption<Value>[];
  readonly value: Value;
  /** Called only when the choice really changes. */
  readonly onChange: (value: Value) => void;
  readonly disabled?: boolean;
  readonly className?: string;
}

const STEPS: Readonly<Record<string, number>> = {
  ArrowLeft: -1,
  ArrowUp: -1,
  ArrowRight: 1,
  ArrowDown: 1,
};

/**
 * One exclusive choice drawn as segments (UXD-20). The semantics stay a native radio group: arrows
 * move and select, Tab leaves the group. Not for navigation (NavigationTabs) or multiple filters.
 */
export function SegmentedControl<Value extends string>({
  label,
  options,
  value,
  onChange,
  disabled = false,
  className,
}: SegmentedControlProps<Value>) {
  const id = useId();
  const indicator = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const bar = indicator.current;
    const group = bar?.parentElement;
    const selected = group?.querySelector<HTMLElement>(".ids-choice__row:has(input:checked)");
    if (!bar || !group || typeof ResizeObserver === "undefined") return;
    if (!selected) {
      bar.hidden = true;
      return;
    }
    // Segments have different widths and can wrap. Measure within the group, even under zoom.
    const place = () => {
      bar.style.transform = `translate(${selected.offsetLeft}px, ${selected.offsetTop}px)`;
      bar.style.width = `${selected.offsetWidth}px`;
      bar.style.height = `${selected.offsetHeight}px`;
      bar.hidden = false;
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(group);
    group.querySelectorAll(".ids-choice__row").forEach((row) => observer.observe(row));
    return () => observer.disconnect();
  }, [value, options]);
  const select = (next: string) => {
    const option = options.find((candidate) => candidate.value === next);
    if (!disabled && option && option.value !== value) onChange(option.value);
  };
  const move = (event: KeyboardEvent<HTMLInputElement>) => {
    const step = STEPS[event.key];
    if (step === undefined || disabled) return;
    event.preventDefault();
    const index = options.findIndex((option) => option.value === event.currentTarget.value);
    const next = options[(index + step + options.length) % options.length];
    if (!next) return;
    const inputs = event.currentTarget.closest("fieldset")?.querySelectorAll("input") ?? [];
    [...inputs].find((input) => input.value === next.value)?.focus();
    select(next.value);
  };
  return (
    <RadioGroup
      name={`segmented-${id}`}
      label={label}
      orientation="horizontal"
      value={value}
      onChange={select}
      disabled={disabled}
      className={cx("ids-segmented", className)}
    >
      <span ref={indicator} aria-hidden hidden className="ids-segmented__indicator" />
      {options.map((option) => (
        <Radio key={option.value} value={option.value} label={option.label} onKeyDown={move} />
      ))}
    </RadioGroup>
  );
}

export type CollectionView = "lista" | "bloques";

export interface ViewSwitcherProps {
  readonly value: CollectionView;
  readonly onChange: (value: CollectionView) => void;
  readonly label?: string;
  readonly disabled?: boolean;
  /** Visible names of the options; the values stay `lista` and `bloques` (e.g. «Tablero»). */
  readonly labels?: Readonly<Record<CollectionView, string>>;
}
const DEFAULT_LABELS = { lista: "Tabla", bloques: "Tarjetas" } as const;

/** Controlled view choice. URL/storage belong to the host; only user changes are announced here. */
export function ViewSwitcher({
  value,
  onChange,
  label = "Vista de los registros",
  disabled = false,
  labels = DEFAULT_LABELS,
}: ViewSwitcherProps) {
  const [announcement, setAnnouncement] = useState<{ text: string; sequence: number } | null>(null);
  const change = (next: CollectionView) => {
    onChange(next);
    setAnnouncement((previous) => ({
      text: `Vista de ${labels[next].toLowerCase()}.`,
      sequence: (previous?.sequence ?? 0) + 1,
    }));
  };
  return (
    <div className="ids-view-switcher">
      <SegmentedControl
        label={label}
        value={value}
        onChange={change}
        disabled={disabled}
        options={[
          { value: "lista", label: labels.lista },
          { value: "bloques", label: labels.bloques },
        ]}
      />
      <LiveRegion aria-label="Cambio de vista" className="ids-visually-hidden">
        {announcement && <span key={announcement.sequence}>{announcement.text}</span>}
      </LiveRegion>
    </div>
  );
}
