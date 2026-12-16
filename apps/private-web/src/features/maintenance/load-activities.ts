import { maintenancePageSchema, type MaintenancePage } from "@ice24/contracts";

// A day can span multiple pages. Never present a partial calendar after a failed page.
export async function loadActivities(
  search: URLSearchParams,
  calendar: boolean,
  read: (query: URLSearchParams) => Promise<Response | null>,
): Promise<{ response: Response | null; page?: MaintenancePage }> {
  const query = new URLSearchParams(search);
  if (calendar) {
    query.delete("cursor");
    query.set("limit", "100");
  }
  const seen = new Set<string>();
  const items: MaintenancePage["items"] = [];
  for (;;) {
    const response = await read(query).catch(() => null);
    if (!response?.ok) return { response };
    const parsed = maintenancePageSchema.safeParse(await response.json().catch(() => null));
    if (!parsed.success) return { response };
    const page = parsed.data;
    if (!calendar) return { response, page };
    for (const row of page.items) {
      if (seen.has(row.id)) return { response };
      seen.add(row.id);
      items.push(row);
    }
    if (!page.nextCursor) return { response, page: { ...page, items } };
    if (page.items.at(-1)?.id !== page.nextCursor) return { response };
    query.set("cursor", page.nextCursor);
  }
}
