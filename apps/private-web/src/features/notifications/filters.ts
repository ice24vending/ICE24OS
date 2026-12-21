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

export const SORTS = {
  recent: "Fecha · recientes primero",
  oldest: "Fecha · antiguos primero",
  priority: "Prioridad · mayor primero",
  "priority-asc": "Prioridad · menor primero",
} as const;
export type SortId = keyof typeof SORTS;
/** How the list is read, besides its filter: kept when a detail is opened and on the way back. */
export interface Presentation {
  sort: SortId;
  view: "lista" | "bloques";
}
export const DEFAULT_PRESENTATION: Presentation = { sort: "recent", view: "bloques" };
export const parsePresentation = (sort: unknown, view: unknown): Presentation => ({
  sort: typeof sort === "string" && Object.hasOwn(SORTS, sort) ? (sort as SortId) : "recent",
  view: view === "lista" ? "lista" : "bloques",
});
/** Query of the API for a filter and an order. */
export const apiQuery = (filter: FilterId, sort: SortId) =>
  [filterOf(filter).query, sort === "recent" ? "" : `sort=${sort}`].filter(Boolean).join("&");

function queryString(
  filter: FilterId,
  cursor?: string | null,
  { sort, view } = DEFAULT_PRESENTATION,
) {
  const query = new URLSearchParams();
  if (filter !== "todas") query.set("filtro", filter);
  if (sort !== DEFAULT_PRESENTATION.sort) query.set("orden", sort);
  if (view !== DEFAULT_PRESENTATION.view) query.set("vista", view);
  const validCursor = parseCursor(cursor);
  if (validCursor) query.set("cursor", validCursor);
  return query.size ? `?${query}` : "";
}

export const filterHref = (id: FilterId, cursor?: string | null, presentation?: Presentation) =>
  `/notifications${queryString(id, cursor, presentation)}`;
/** «Volver» restores the filtered source page, including a row reached through «Cargar más». */
export const detailHref = (
  id: string,
  filter: FilterId = "todas",
  cursor?: string | null,
  presentation?: Presentation,
) => `/notifications/${id}${queryString(filter, cursor, presentation)}`;
