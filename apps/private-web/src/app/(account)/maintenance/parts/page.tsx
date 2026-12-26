import { usedPartsQuerySchema, usedPartsPageSchema } from "@ice24/contracts";
import { redirect } from "next/navigation";
import { readBrowserSession } from "../../../../server/session/session";
import { callPrivateApi } from "../../../../server/session/supabase-auth";
import { authorizeWorkOrderBff } from "../../../../features/work-orders/work-orders-authorization";
import { UsedPartsScreen } from "../../../../features/work-orders/used-parts-screen";
import "../../../../features/work-orders/used-parts.css";

export const metadata = { title: "Insumos y refacciones" };
export const dynamic = "force-dynamic";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await readBrowserSession();
  if (!session?.contextId) redirect("/?error=expired");
  const denied = await authorizeWorkOrderBff(session, "read");
  const raw = await searchParams;
  const filters = usedPartsQuerySchema.safeParse({
    ...Object.fromEntries(
      Object.entries(raw).filter(
        ([key, value]) => Object.hasOwn(usedPartsQuerySchema.shape, key) && value !== "",
      ),
    ),
    machineId: session.focus?.machineId ?? (raw.machineId || undefined),
  });
  const response =
    !denied && filters.success
      ? await callPrivateApi(
          `work-orders/parts?${new URLSearchParams(
            Object.entries(filters.data)
              .filter(([, value]) => value !== undefined)
              .map(([key, value]) => [key, String(value)]),
          )}`,
          session,
        ).catch(() => null)
      : null;
  const page = usedPartsPageSchema.safeParse(
    response?.ok ? await response.json().catch(() => null) : null,
  );
  return (
    <UsedPartsScreen
      forbidden={denied?.status === 403 || response?.status === 403}
      query={filters.data ?? null}
      page={page.data ?? null}
      focused={!!session.focus?.machineId}
    />
  );
}
