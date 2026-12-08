"use client";
import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { IconButton, TextField } from "@ice24/ui";

export interface MachineFilterOption {
  value: string;
  label: string;
}
const normalize = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("es-MX");

const subscribe = () => () => undefined;
const clientReady = () => true;
const serverReady = () => false;

/** Search text is never submitted as an ID. Escape/blur restore the committed selection. */
export function MaintenanceMachineFilter({
  options,
  defaultValue = "",
  value: controlledValue,
  onValueChange,
  readOnly = false,
  clearLabel = "Quitar filtro de máquina",
}: {
  options: readonly MachineFilterOption[];
  defaultValue?: string;
  value?: string;
  onValueChange?: (value: string) => void;
  readOnly?: boolean;
  clearLabel?: string;
}) {
  const id = useId();
  const ready = useSyncExternalStore(subscribe, clientReady, serverReady);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [localValue, setValue] = useState(defaultValue);
  const value = controlledValue ?? localValue;
  const label =
    options.find((option) => option.value === value)?.label ??
    (value ? "Máquina no disponible" : "");
  const [text, setText] = useState(label);
  const [previousValue, setPreviousValue] = useState(value);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  if (previousValue !== value) {
    setPreviousValue(value);
    setText(label);
  }
  const matches = options.filter(
    (option) => !text || text === label || normalize(option.label).includes(normalize(text)),
  );
  const choose = (option?: MachineFilterOption) => {
    if (readOnly) return;
    setValue(option?.value ?? "");
    onValueChange?.(option?.value ?? "");
    setText(option?.label ?? "");
    setOpen(false);
    setActive(-1);
  };
  useEffect(() => {
    if (open && active >= 0) list.current?.children[active]?.scrollIntoView?.({ block: "nearest" });
  }, [open, active]);
  return (
    <div className="maintenance-machine-filter">
      <input type="hidden" name="machineId" value={value} />
      <TextField
        ref={input}
        label="Máquina"
        placeholder="Folio o nombre"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-activedescendant={
          open && active >= 0 && matches[active] ? `${id}-${active}` : undefined
        }
        autoComplete="off"
        disabled={!ready}
        readOnly={readOnly}
        value={text}
        onFocus={() => {
          if (readOnly) return;
          setOpen(true);
          setActive(-1);
        }}
        onBlur={() => {
          setOpen(false);
          setText(label);
          setActive(-1);
        }}
        onChange={(event) => {
          setText(event.target.value);
          setOpen(true);
          setActive(-1);
          if (!event.target.value) {
            setValue("");
            onValueChange?.("");
          }
        }}
        onKeyDown={(event) => {
          if (readOnly) return;
          if (event.key === "Escape") {
            event.preventDefault();
            setOpen(false);
            setText(label);
            setActive(-1);
          } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setOpen(true);
            setActive((current) =>
              matches.length
                ? current < 0
                  ? event.key === "ArrowDown"
                    ? 0
                    : matches.length - 1
                  : (current +
                      (event.key === "ArrowDown" ? 1 : matches.length - 1) +
                      matches.length) %
                    matches.length
                : -1,
            );
          } else if (open && matches.length && (event.key === "Home" || event.key === "End")) {
            event.preventDefault();
            setActive(event.key === "Home" ? 0 : matches.length - 1);
          } else if (event.key === "Enter" && open) {
            event.preventDefault();
            if (matches[active]) choose(matches[active]);
          }
        }}
      />
      {value && !readOnly && (
        <IconButton
          type="button"
          variant="tertiary"
          icon="close"
          label={clearLabel}
          disabled={!ready}
          className="maintenance-machine-filter__clear"
          onClick={() => {
            choose();
            input.current?.focus();
          }}
        />
      )}
      {open && (
        <div className="maintenance-machine-filter__popup">
          <ul id={id} ref={list} role="listbox" aria-label="Máquinas disponibles">
            {matches.map((option, index) => (
              <li
                key={option.value}
                id={`${id}-${index}`}
                role="option"
                aria-selected={option.value === value}
                data-active={index === active || undefined}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(option)}
              >
                {option.label}
              </li>
            ))}
          </ul>
          {!matches.length && <p role="status">No hay máquinas con ese folio o nombre.</p>}
        </div>
      )}
    </div>
  );
}
