"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { TextField, type TextFieldProps } from "./field.js";

export interface FilterTextFieldProps extends Omit<
  TextFieldProps,
  "value" | "defaultValue" | "onChange"
> {
  readonly value: string;
  /** Commits after 300 ms without typing, or immediately with Enter. */
  readonly onValueChange: (value: string) => void;
  /** Change when clearing/restoring filters even if the applied value did not change. */
  readonly resetKey?: string | number | undefined;
}

/** Local typing stays responsive while the host commits the filter to its URL or query. */
export function FilterTextField({
  value,
  onValueChange,
  resetKey,
  disabled,
  readOnly,
  onKeyDown,
  onCompositionStart,
  onCompositionEnd,
  ...props
}: FilterTextFieldProps) {
  const [draft, setDraft] = useState({
    text: value,
    observed: value,
    resetKey,
    submitted: null as string | null,
  });
  const [composing, setComposing] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const commitValue = useRef(onValueChange);
  useEffect(() => {
    commitValue.current = onValueChange;
  }, [onValueChange]);

  if (draft.observed !== value || draft.resetKey !== resetKey) {
    // An echo of our last query must not discard text entered while navigation was pending.
    setDraft({
      text: draft.resetKey === resetKey && draft.submitted === value ? draft.text : value,
      observed: value,
      resetKey,
      submitted: null,
    });
  }

  const cancel = useCallback(() => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
  }, []);
  const commit = useCallback((next: string) => {
    setDraft((current) => ({ ...current, submitted: next }));
    commitValue.current(next);
  }, []);
  useEffect(() => {
    if (
      !disabled &&
      !readOnly &&
      !composing &&
      draft.text !== value &&
      draft.text !== draft.submitted
    ) {
      timer.current = setTimeout(() => {
        timer.current = null;
        commit(draft.text);
      }, 300);
    }
    return cancel;
  }, [draft.text, draft.submitted, value, resetKey, disabled, readOnly, composing, cancel, commit]);

  return (
    <TextField
      {...props}
      disabled={disabled}
      readOnly={readOnly}
      value={draft.text}
      onChange={(event) => setDraft((current) => ({ ...current, text: event.target.value }))}
      onKeyDown={(event) => {
        onKeyDown?.(event);
        if (
          event.defaultPrevented ||
          event.key !== "Enter" ||
          event.nativeEvent.isComposing ||
          composing
        )
          return;
        event.preventDefault();
        cancel();
        if (!disabled && !readOnly && draft.text !== value && draft.text !== draft.submitted)
          commit(draft.text);
      }}
      onCompositionStart={(event) => {
        cancel();
        setComposing(true);
        onCompositionStart?.(event);
      }}
      onCompositionEnd={(event) => {
        setComposing(false);
        onCompositionEnd?.(event);
      }}
    />
  );
}
