"use client";
import { IconButton, LiveRegion } from "@ice24/ui";
import { useState, type ReactNode } from "react";

export interface TechnicalDetail {
  readonly label: string;
  /** Exact value, also what «Copiar» writes. Null: nothing to copy, only `fallback` is shown. */
  readonly value: string | null;
  readonly fallback?: string | undefined;
}

/** «Identificadores técnicos» (UXD-24): support data, folded by default and copied exactly. */
export function TechnicalDetails({
  items,
  children,
}: {
  readonly items: readonly TechnicalDetail[];
  readonly children?: ReactNode;
}) {
  const [message, setMessage] = useState("");
  async function copy({ label, value }: TechnicalDetail) {
    try {
      await navigator.clipboard.writeText(value!);
      setMessage(`${label}: copiado.`);
    } catch {
      setMessage("No pudimos copiar. Selecciona el texto y cópialo.");
    }
  }
  return (
    <details className="technical-details">
      <summary>Identificadores técnicos</summary>
      <dl>
        {items.map((item) => (
          <div key={item.label}>
            <dt>{item.label}</dt>
            <dd>
              {item.value === null ? (
                (item.fallback ?? "No aplica")
              ) : (
                <>
                  <code>{item.value}</code>
                  <IconButton
                    icon="copy"
                    size="sm"
                    label={`Copiar ${item.label}`}
                    onClick={() => void copy(item)}
                  />
                </>
              )}
            </dd>
          </div>
        ))}
      </dl>
      {children}
      <LiveRegion className="technical-details__status">{message}</LiveRegion>
    </details>
  );
}
