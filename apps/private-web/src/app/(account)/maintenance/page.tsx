import { redirect } from "next/navigation";
import { Suspense } from "react";
import Loading from "./loading";
import { upstreamCorrelation } from "../../../server/bff/responses";
import { demoStateOf } from "../../../server/demo/session";
import {
  maintenanceQuerySchema,
  maintenancePageSchema,
  type MaintenanceQuery,
} from "@ice24/contracts";
import { readBrowserSession } from "../../../server/session/session";
import { callPrivateApi } from "../../../server/session/supabase-auth";
import { guardDestination, loadAccountShell } from "../../../server/account/shell";
import { DestinationDenied } from "../../../features/navigation/destination-denied";
import { RoutedScheduledScreen } from "../../../features/maintenance/scheduled-screen";
import "../../../features/maintenance/maintenance.css";

export const metadata = { title: "Mantenimiento" };

// Resolve the request clock on the server and pass a stable value to the client calendar.
function requestToday() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Mexico_City",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(
    new Date(
      process.env.ICE24_DEMO_MODE === "1" ? (process.env.ICE24_DEMO_NOW ?? Date.now()) : Date.now(),
    ),
  );
}

export default function MaintenancePage(props: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<Loading />}>
      <MaintenanceContent {...props} />
    </Suspense>
  );
}
async function MaintenanceContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await readBrowserSession();
  if (!session) redirect("/?error=expired");
  const denied = await guardDestination("maintenance");
  if (denied) return <DestinationDenied denied={denied} />;
  const params = await searchParams;
  const values = Object.fromEntries(
    Object.entries(params).filter(([key, value]) => key !== "view" && value !== ""),
  );
  // «Vencidas» always includes the critical ones; older links filtered by the narrower state.
  if (values.state === "overdue" || values.state === "upcoming") {
    values.due ??= values.state;
    delete values.state;
  }
  if (session.focus?.branchId) values.branchId = session.focus.branchId;
  if (session.focus?.machineId) values.machineId = session.focus.machineId;
  const parsed = maintenanceQuerySchema.safeParse(values);
  const filters = parsed.success
    ? parsed.data
    : (Object.fromEntries(
        Object.entries(maintenanceQuerySchema.shape).flatMap(([key, schema]) => {
          const field = schema.safeParse(values[key]);
          return field.success && field.data !== undefined ? [[key, field.data]] : [];
        }),
      ) as MaintenanceQuery);
  const shell = await loadAccountShell(session);
  const query = new URLSearchParams(
    Object.entries(filters).map(([key, value]) => [key, String(value)]),
  );
  const response = parsed.success
    ? await callPrivateApi(`maintenance/activities?${query}`, session, {
        signal: AbortSignal.timeout(10000),
      }).catch(() => null)
    : null;
  const page = response?.ok
    ? maintenancePageSchema.safeParse(await response.json().catch(() => null))
    : null;
  return (
    <RoutedScheduledScreen
      key={session.contextId}
      lockedMachineId={session.focus?.machineId ?? undefined}
      lockedBranchId={session.focus?.branchId ?? undefined}
      today={requestToday()}
      items={page?.success ? page.data.items : []}
      nextCursor={page?.success ? page.data.nextCursor : null}
      filters={filters}
      validationError={parsed.success ? undefined : parsed.error.issues[0]?.message}
      assigneeOptions={
        page?.success
          ? page.data.assignees.map((person) => ({
              value: person.id,
              label: person.name ?? "Responsable no disponible",
            }))
          : []
      }
      activityOptions={page?.success ? page.data.activities : []}
      totals={page?.success ? page.data.totals : undefined}
      calendar={params.view !== "list"}
      canAssign={shell.capabilities?.permissions.includes("maintenance.orders-assign") ?? false}
      canReadMachines={shell.destinations.some((destination) => destination.key === "machines")}
      failure={
        params.view !== "list" && demoStateOf(session)?.network === "offline"
          ? "offline"
          : response?.status === 403
            ? "forbidden"
            : page?.success || !parsed.success
              ? undefined
              : "error"
      }
      correlationId={
        params.view !== "list" && response && !response.ok
          ? await upstreamCorrelation(response)
          : undefined
      }
      readOnly={shell.mode === "READ_ONLY"}
      machineOptions={
        shell.selector.options && shell.selector.options !== "forbidden"
          ? shell.selector.options.machines.map((m) => ({
              value: m.id,
              label: `${m.code} · ${m.name}`,
            }))
          : []
      }
      branchOptions={
        shell.selector.options && shell.selector.options !== "forbidden"
          ? shell.selector.options.branches.map((b) => ({ value: b.id, label: b.name }))
          : []
      }
    />
  );
}
