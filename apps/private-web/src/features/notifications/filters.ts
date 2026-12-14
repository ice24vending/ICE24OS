import { notificationQuerySchema } from "@ice24/contracts";

/** Filters of the alert center, shared by the server page (`?filtro=`) and the client. */
export const PINNED_FILTER = {
  id: "criticas-sin-enterado",
  label: "Críticas sin enterado",
  query: "pinned=true",
} as const;
export const FILTERS = [
  { id: "todas", label: "Todas", query: "" },
  PINNED_FILTER,
  { id: "criticas", label: "Críticas", query: "priority=critical" },
  {
    id: "urgentes-sin-enterado",
    label: "Alta y crítica sin enterado",
    query: "urgent=true&unacknowledged=true",
  },
  { id: "no-enteradas", label: "No enteradas", query: "unacknowledged=true" },
  { id: "en-atencion", label: "En atención", query: "status=in_progress" },
  { id: "resueltas", label: "Resueltas", query: "status=resolved" },
] as const;
export type FilterId = (typeof FILTERS)[number]["id"] | typeof PINNED_FILTER.id;

const ALL = FILTERS;
export const filterOf = (id: FilterId) => ALL.find((filter) => filter.id === id)!;
export const parseFilter = (value: unknown): FilterId =>
  ALL.find((filter) => filter.id === value)?.id ?? "todas";
/** Opaque pagination token: same size/type gate as the API, never a user-supplied path. */
export function parseCursor(value: unknown): string | null {
  const parsed = notificationQuerySchema.shape.cursor.safeParse(value);
  return parsed.success ? (parsed.data ?? null) : null;
}

function queryString(filter: FilterId, cursor?: string | null) {
  const query = new URLSearchParams();
  if (filter !== "todas") query.set("filtro", filter);
  const validCursor = parseCursor(cursor);
  if (validCursor) query.set("cursor", validCursor);
  return query.size ? `?${query}` : "";
}

export const filterHref = (id: FilterId, cursor?: string | null) =>
  `/notifications${queryString(id, cursor)}`;
/** «Volver» restores the filtered source page, including a row reached through «Cargar más». */
export const detailHref = (id: string, filter: FilterId = "todas", cursor?: string | null) =>
  `/notifications/${id}${queryString(filter, cursor)}`;
