/** A displayed date always uses the account's explicit IANA zone, never the host's zone. */
export function formatOperationalDate(value: string | null, timeZone: string | null): string {
  if (value === null) return "Sin registro";
  if (timeZone === null) return "Zona horaria no disponible";
  return new Intl.DateTimeFormat("es-MX", {
    dateStyle: "medium",
    timeStyle: "short",
    hour12: false,
    timeZone,
  }).format(new Date(value));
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
