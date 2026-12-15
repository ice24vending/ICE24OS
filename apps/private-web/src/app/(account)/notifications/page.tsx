import { redirect } from "next/navigation";
import {
  notificationPageSchema,
  notificationSummarySchema,
  type NotificationPage,
  type NotificationSummary,
} from "@ice24/contracts";
import { readBrowserSession } from "../../../server/session/session";
import { callPrivateApi } from "../../../server/session/supabase-auth";
import { NotificationCenter } from "../../../features/notifications/center";
import type { FailureKind } from "../../../components/system-state/failure";
import "../../../features/notifications/notifications.css";
import { guardDestination } from "../../../server/account/shell";
import { DestinationDenied } from "../../../features/navigation/destination-denied";
import { upstreamCorrelation } from "../../../server/bff/responses";
import {
  apiQuery,
  parseCursor,
  parseFilter,
  parsePresentation,
} from "../../../features/notifications/filters";
import { notificationRequestTime } from "../../../server/notifications/time-zone";

export const metadata = { title: "Avisos" };

export const dynamic = "force-dynamic";
export default async function NotificationCenterPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // Unknown or repeated values fall back to «Todas»; only the fixed filter queries reach the API.
  const params = await searchParams;
  const filter = parseFilter(params.filtro);
  const cursor = parseCursor(params.cursor);
  const presentation = parsePresentation(params.orden, params.vista);
  const session = await readBrowserSession();
  if (!session) redirect("/?error=expired");
  if (!session.contextId) redirect("/access/context");
  const denied = await guardDestination("notifications");
  if (denied) return <DestinationDenied denied={denied} />;
  let summary: NotificationSummary | null = null,
    pinned: NotificationPage | null = null,
    page: NotificationPage | null = null,
    failure: { kind: FailureKind; message: string; correlationId?: string | undefined } | null =
      null;
  try {
    const call = (path: string) =>
      callPrivateApi(path, session, { signal: AbortSignal.timeout(10000) });
    const query = new URLSearchParams(apiQuery(filter, presentation.sort));
    query.set("limit", "20");
    if (cursor) query.set("cursor", cursor);
    const [summaryResponse, pinnedResponse, listResponse] = await Promise.all([
      call("notifications/summary"),
      call("notifications?pinned=true&limit=20"),
      call(`notifications?${query}`),
    ]);
    if (summaryResponse.ok && pinnedResponse.ok && listResponse.ok) {
      summary = notificationSummarySchema.parse(await summaryResponse.json());
      pinned = notificationPageSchema.parse(await pinnedResponse.json());
      page = notificationPageSchema.parse(await listResponse.json());
    } else
      failure =
        listResponse.status === 403
          ? {
              kind: "forbidden",
              message: "No tienes permiso para consultar avisos en este contexto.",
            }
          : listResponse.status === 401
            ? { kind: "session", message: "Tu sesión expiró. Inicia sesión nuevamente." }
            : { kind: "error", message: "No fue posible cargar los avisos. Intenta nuevamente." };
    if (failure?.kind === "error")
      failure = { ...failure, correlationId: await upstreamCorrelation(listResponse) };
  } catch {
    failure = {
      kind: "error",
      message: "Los avisos no están disponibles. Intenta nuevamente.",
    };
  }
  return (
    <NotificationCenter
      key={session.contextId}
      contextId={session.contextId}
      csrfToken={session.csrfToken}
      initialSummary={summary}
      initialPinned={pinned}
      initialPage={page}
      initialFailure={failure}
      initialFilter={filter}
      initialCursor={cursor}
      initialPresentation={presentation}
      timeZone={summary?.timeZone ?? null}
      initialNow={notificationRequestTime()}
    />
  );
}
