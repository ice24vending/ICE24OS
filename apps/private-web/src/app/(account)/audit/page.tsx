import { redirect } from "next/navigation";
import { auditPageSchema, type AuditPage } from "@ice24/contracts";
import { readBrowserSession } from "../../../server/session/session";
import { callPrivateApi } from "../../../server/session/supabase-auth";
import { AuditViewer, type InitialFailure } from "../../../features/audit/viewer";
import {
  AUDIT_PAGE_SIZE,
  auditPagination,
  auditReturn,
  toQuery,
  validateFilters,
} from "../../../features/audit/filters";
import { demoStateOf } from "../../../server/demo/session";
import { guardDestination } from "../../../server/account/shell";
import { AuditPageContent } from "../../../features/audit/page-frame";
import { ServiceState } from "../../../components/system-state/service-state";
import { upstreamCorrelation } from "../../../server/bff/responses";

export const metadata = { title: "Auditoría" };

export const dynamic = "force-dynamic";
export default async function AuditPageView({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await readBrowserSession();
  if (!session) redirect("/?error=expired");
  if (!session.contextId) redirect("/access/context");
  const denied = await guardDestination("audit");
  if (denied)
    return (
      <AuditPageContent title={denied.label}>
        <div style={{ paddingBlock: "clamp(1rem, 2.5vw, 2rem) clamp(1.5rem, 5vw, 4rem)" }}>
          <h1>{denied.label}</h1>
          <ServiceState
            kind="forbidden"
            message={`No tienes permiso para abrir «${denied.label}» en esta cuenta. Si lo necesitas, solicítalo al propietario de la cuenta o a ICE24.`}
          />
          <p className="destination-denied__reference">
            Folio para soporte: <code>{denied.correlationId}</code>
          </p>
        </div>
      </AuditPageContent>
    );
  // Deep links (e.g. a job's correlation) open the viewer already filtered.
  const raw = Object.fromEntries(
    Object.entries(await searchParams).flatMap(([key, value]) =>
      typeof value === "string" ? [[key, value]] : [],
    ),
  );
  const { filters, errors } = validateFilters(raw);
  const pagination = auditPagination(raw);
  let initial: AuditPage | null = null,
    canGlobal = false,
    failure: InitialFailure | null = null;
  try {
    const { scope, ...rest } = filters;
    const query = new URLSearchParams(toQuery(rest));
    query.set("limit", String(AUDIT_PAGE_SIZE));
    const cursor = pagination.cursors[pagination.page];
    if (cursor) query.set("cursor", cursor);
    const [account, global] = await Promise.all([
      callPrivateApi(`${scope === "global" ? "admin/" : ""}audit-events?${query}`, session, {
        signal: AbortSignal.timeout(10000),
      }),
      callPrivateApi("admin/audit-events?limit=1", session, { signal: AbortSignal.timeout(10000) }),
    ]);
    canGlobal = global.ok;
    if (account.ok) initial = auditPageSchema.parse(await account.json());
    else
      failure =
        account.status === 403
          ? {
              kind: "forbidden",
              message:
                "No tienes permiso para consultar la auditoría de esta cuenta. Solicítalo al propietario o a ICE24.",
            }
          : account.status === 401
            ? { kind: "session", message: "Tu sesión expiró. Inicia sesión nuevamente." }
            : { kind: "error", message: "No fue posible cargar la auditoría. Intenta nuevamente." };
    if (failure?.kind === "error")
      failure = { ...failure, correlationId: await upstreamCorrelation(account) };
  } catch {
    failure =
      demoStateOf(session)?.network === "offline"
        ? { kind: "offline", message: "Necesitas conexión para consultar la auditoría." }
        : { kind: "error", message: "La auditoría no está disponible. Intenta nuevamente." };
  }
  return (
    <AuditViewer
      key={session.contextId}
      contextId={session.contextId}
      initial={initial}
      initialFailure={failure}
      initialFilters={filters}
      initialErrors={errors}
      canGlobal={canGlobal}
      initialPagination={pagination}
      returnTo={raw.origen ? auditReturn(raw.origen) : undefined}
    />
  );
}
