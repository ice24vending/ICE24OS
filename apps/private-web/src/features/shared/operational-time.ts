/**
 * Date conventions (UXD-20). One helper for every screen:
 * - an instant (`2026-10-21T00:30:00Z`) is shown in an explicit IANA zone, never the host's; a
 *   missing zone says so instead of assuming one;
 * - a civil date (installation, warranty: `2026-10-21`) is a day, not an instant, and is never
 *   shifted by a zone;
 * - audit detail may keep seconds and use `UTC` as its zone.
 */
export interface OperationalDateOptions {
  /** Only the day of the instant, still computed in `timeZone`. */
  readonly dateOnly?: boolean;
  /** Seconds, for audit and support detail. */
  readonly seconds?: boolean;
}

/** A displayed date always uses the account's explicit IANA zone, never the host's zone. */
export function formatOperationalDate(
  value: string | null,
  timeZone: string | null,
  { dateOnly = false, seconds = false }: OperationalDateOptions = {},
): string {
  if (value === null) return "Sin registro";
  if (timeZone === null) return "Zona horaria no disponible";
  return new Intl.DateTimeFormat("es-MX", {
    dateStyle: "medium",
    ...(dateOnly ? {} : { timeStyle: seconds ? "medium" : "short", hour12: false }),
    timeZone,
  }).format(new Date(value));
}

const CIVIL_DATE = /^(\d{4}-\d{2}-\d{2})(?:$|T)/;

/** A civil date keeps its own day in every zone; a timestamp is read by its calendar part. */
export function formatCivilDate(value: string | null | undefined): string {
  const day = value?.match(CIVIL_DATE)?.[1];
  if (!day || Number.isNaN(Date.parse(`${day}T00:00:00Z`))) return "Sin registro";
  return new Intl.DateTimeFormat("es-MX", { dateStyle: "medium", timeZone: "UTC" }).format(
    new Date(`${day}T00:00:00Z`),
  );
}

/** `now` is supplied by the server and shared during hydration; it is an instant, not a day. */
export function formatElapsed(value: string, now: number): string {
  const delta = now - Date.parse(value);
  const minutes = Math.floor(Math.abs(delta) / 60_000);
  if (minutes < 1) return "hace un momento";
  const hours = Math.floor(minutes / 60);
  const amount = minutes < 60 ? minutes : hours < 48 ? hours : Math.floor(hours / 24);
  const unit = minutes < 60 ? "min" : hours < 48 ? "h" : amount === 1 ? "día" : "días";
  return delta < 0 ? `en ${amount} ${unit}` : `hace ${amount} ${unit}`;
}
