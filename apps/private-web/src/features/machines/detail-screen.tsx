"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { machineAttentionSchema, type MachineAttention } from "@ice24/contracts";
import { ButtonLink, Card, DetailLayout, KpiCard, MachineTriad, StatusTag } from "@ice24/ui";
import { ServiceState } from "../../components/system-state/service-state";
import { toFailure, type Failure } from "../../components/system-state/failure";
import { useAccountAccess } from "../account-shell/access-provider";
import { createEquipmentClient } from "../equipment/configuration-client";
import {
  MachineComponentsPanel,
  MachineFrequenciesPanel,
} from "../equipment/machine-configuration";
import { FROM_PARAM } from "../navigation/deep-links";
import { ReturnLink, rowLinkId } from "../navigation/return-focus";
import { formatOperationalDate } from "../shared/operational-time";
import { MachineSensitiveActions } from "./machine-administration";
import { MachineGeneralData } from "./machine-editor";
import { MachineActivity } from "./machine-activity";
import { OPERATION } from "./model";
import {
  machineAccessSchema,
  machineBranchSchema,
  machineDetailSchema,
  machineTransferSchema,
  machinePermissions,
  machineReturn,
  PUBLICATION,
  SECTION_PARAM,
  type MachineDetail,
} from "./detail-model";

export function MachineDetailScreen({
  id,
  contextId,
  csrfToken,
  permissions,
  denied,
}: {
  id: string;
  contextId: string;
  csrfToken: string;
  permissions: readonly string[];
  denied?: { label: string; correlationId: string } | null;
}) {
  const client = useMemo(() => createEquipmentClient(contextId, csrfToken), [contextId, csrfToken]);
  const { canWrite, online, syncMode } = useAccountAccess();
  // «Volver a …» returns to the list, branch or summary exactly as it was read (UXD-20, UXD-22).
  const params = useSearchParams();
  const back = machineReturn(params.get(FROM_PARAM));
  // Several activities can lead to the same machine or its frequency tab.
  const activity = params.get("actividad");
  const activityTarget =
    (back.name === "actividades" || back.name === "el calendario") &&
    activity &&
    /^(maquina|frecuencia)-[0-9a-f-]{36}$/i.test(activity)
      ? activity
      : null;
  const ref = useRef<HTMLDivElement>(null);
  const initialFocus = useRef(false);
  const load = useCallback(async () => {
    const [machine, access, attention] = await Promise.all([
      client.get(`machines/${id}/status`).then(machineDetailSchema.parse),
      client.get("equipment-workspace").then(machineAccessSchema.parse),
      // The totals are a complement: without them the record still opens, with «Sin datos».
      client
        .get(`machines/${id}/attention`)
        .then(machineAttentionSchema.parse)
        .catch(() => null),
    ]);
    const [branches, transfers] =
      access.accountWide || access.canManage
        ? await Promise.all([
            client.get("branches").then((value) => machineBranchSchema.array().parse(value)),
            client
              .get("machine-transfers")
              .then((value) => machineTransferSchema.array().parse(value)),
          ])
        : [[], []];
    return {
      machine,
      access,
      attention,
      branches,
      transfers: transfers.filter((row) => row.machine_id === id),
    };
  }, [client, id]);
  const [data, setData] = useState<Awaited<ReturnType<typeof load>>>();
  const [failure, setFailure] = useState<Failure>();
  const [loading, setLoading] = useState(!denied);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (denied) return;
    let active = true;
    load().then(
      (result) => {
        if (active) {
          setData(result);
          syncMode(result.access.accessMode);
          setFailure(undefined);
          setLoading(false);
        }
      },
      (error: unknown) => {
        if (active) {
          setFailure(toFailure(error, "No fue posible cargar la ficha."));
          setLoading(false);
        }
      },
    );
    return () => {
      active = false;
    };
  }, [load, attempt, denied, syncMode]);
  useEffect(() => {
    const main = ref.current?.closest("main");
    if (main) main.dataset.pageReady = String(!loading);
    // Full-document links from maintenance do not trigger the shell's client-navigation effect.
    // If the shell already focused the heading, or the user moved focus, leave it there.
    if (!loading && !initialFocus.current) {
      initialFocus.current = true;
      if (document.activeElement === document.body) {
        const heading = main?.querySelector("h1");
        if (heading) {
          heading.dataset.initialFocus = "";
          heading.tabIndex = -1;
          heading.focus({ preventScroll: true });
        }
      }
    }
  }, [loading]);
  const refresh = async () => {
    const result = await load();
    setData(result);
    syncMode(result.access.accessMode);
  };
  const machine = data?.machine;
  const name = machine?.data.internalName || machine?.machine_code || "Ficha de máquina";
  const access =
    machine && data
      ? machinePermissions(machine, data.access, permissions, canWrite && online)
      : null;
  const state = denied ? (
    <ServiceState
      kind="forbidden"
      message={`No tienes permiso para abrir «${denied.label}» en esta cuenta.`}
      correlationId={denied.correlationId}
    />
  ) : loading ? (
    <ServiceState kind="loading" title="Cargando ficha de máquina" />
  ) : failure ? (
    <ServiceState
      {...failure}
      onRetry={() => {
        setLoading(true);
        setAttempt((n) => n + 1);
      }}
    />
  ) : undefined;
  const totals = machine && access && (
    <Totals
      id={id}
      totals={data?.attention ?? null}
      maintenance={access.maintenance}
      tickets={access.tickets}
    />
  );
  return (
    <div ref={ref} className="machine-detail__content">
      <DetailLayout
        title={name}
        identifier={machine?.machine_code}
        description={
          machine &&
          [
            machine.modelName || "Modelo sin registrar",
            machine.branchName || "Sin registro de sucursal",
          ].join(" · ")
        }
        breadcrumbs={[
          // Opened from its branch: Sucursales › Cumbres › Purificadora Cumbres.
          ...(back.name === "la sucursal" && machine
            ? [
                { label: "Sucursales", href: "/branches" },
                { label: machine.branchName ?? "Sucursal", href: back.href },
              ]
            : [{ label: "Máquinas", href: back.name === "Máquinas" ? back.href : "/machines" }]),
          { label: name },
        ]}
        backLink={
          <ReturnLink
            href={back.href}
            linkId={rowLinkId(
              activityTarget ??
                (back.name === "Resumen" && params.get("origen") === "vista" ? "vista-" + id : id),
            )}
            listName={back.name}
          />
        }
        statuses={
          machine && (
            <StatusTag
              tone={
                machine.operational_status ? OPERATION[machine.operational_status].tone : "nodata"
              }
              dimension="Estado operativo"
            >
              {machine.operational_status
                ? OPERATION[machine.operational_status].label
                : "Sin registro"}
            </StatusTag>
          )
        }
        actions={
          access && (
            <>
              {access.report && (
                <ButtonLink
                  href={`/maintenance/tickets/new?machineId=${id}`}
                  variant="primary"
                  icon="warning"
                >
                  Reportar falla
                </ButtonLink>
              )}
              {access.tickets && (
                <ButtonLink
                  href={`/maintenance/tickets?machineId=${id}`}
                  variant="secondary"
                  icon="inbox"
                >
                  Ver tickets
                </ButtonLink>
              )}
            </>
          )
        }
        status={state}
        defaultTab={params.get(SECTION_PARAM) ?? undefined}
        tabsLabel="Secciones de la máquina"
        tabs={
          machine && data && access
            ? [
                {
                  id: "summary",
                  label: "Resumen",
                  icon: "home" as const,
                  content: (
                    <div className="machine-detail__columns">
                      <Condition machine={machine} />
                      <MachineGeneralData
                        machine={machine}
                        branches={data.branches}
                        canManage={access.manage}
                        disabled={!access.write}
                        hasMfa={data.access.hasMfa}
                        client={client}
                        refresh={refresh}
                      />
                      {(access.manage || data.transfers.length > 0) && (
                        <div className="machine-detail__wide">
                          <MachineSensitiveActions
                            machine={machine}
                            transfers={data.transfers}
                            canManage={access.manage}
                            disabled={!access.write}
                            hasMfa={data.access.hasMfa}
                            client={client}
                            refresh={refresh}
                          />
                        </div>
                      )}
                    </div>
                  ),
                },
                {
                  id: "components",
                  label: "Componentes",
                  icon: "component" as const,
                  content: (
                    <MachineComponentsPanel
                      machineId={id}
                      modelId={machine.model_id}
                      client={client}
                      mode={access.components}
                      canCreateOwn={access.createOwn}
                    />
                  ),
                },
                {
                  id: "frequencies",
                  label: "Frecuencias y alertas",
                  icon: "bell" as const,
                  content: (
                    <MachineFrequenciesPanel
                      machineId={id}
                      client={client}
                      mode={access.frequencies}
                      timezone={machine.timezone ?? null}
                    />
                  ),
                },
                {
                  id: "calendar",
                  label: "Calendario",
                  icon: "calendar" as const,
                  content: (
                    <MachineActivity
                      machineId={id}
                      client={client}
                      calendar
                      permissions={access}
                      timezone={machine.timezone}
                    />
                  ),
                },
              ].map((tab) => ({
                ...tab,
                content: (
                  <>
                    {totals}
                    {tab.content}
                  </>
                ),
              }))
            : []
        }
        history={
          machine &&
          access && (
            <>
              {totals}
              <MachineActivity
                machineId={id}
                client={client}
                permissions={access}
                contextId={contextId}
              />
            </>
          )
        }
      />
    </div>
  );
}

/** Each total opens its own list, filtered to exactly those records. */
function Totals({
  id,
  totals,
  maintenance,
  tickets,
}: {
  id: string;
  totals: MachineAttention | null;
  maintenance: boolean;
  tickets: boolean;
}) {
  if (!maintenance && !tickets) return null;
  const day = (value: string | null | undefined, prefix: string) =>
    value && totals
      ? `${prefix} ${formatOperationalDate(value, totals.timezone, { dateOnly: true })}`
      : undefined;
  return (
    <div className="machine-detail__totals">
      {maintenance && (
        <>
          <KpiCard
            label="Actividades vencidas"
            href={`/maintenance?view=list&machineId=${id}&due=overdue`}
            value={totals?.overdue ?? null}
            period="Ahora"
            context={day(totals?.overdueSince, "la más antigua venció el")}
            icon="warning"
            tone={totals?.overdue ? "danger" : "nodata"}
          />
          <KpiCard
            label="Próximas a vencer"
            href={`/maintenance?view=list&machineId=${id}&due=upcoming`}
            value={totals?.upcoming ?? null}
            period="Según su aviso"
            context={day(totals?.nextDueAt, "la primera vence el")}
            icon="calendar"
            tone={totals?.upcoming ? "warning" : "nodata"}
          />
        </>
      )}
      {tickets && (
        <KpiCard
          label="Tickets abiertos"
          href={`/maintenance/tickets?machineId=${id}&metric=open`}
          value={totals?.openTickets ?? null}
          period="Ahora"
          context={
            totals?.urgentTickets
              ? `${totals.urgentTickets} de prioridad alta o crítica`
              : undefined
          }
          icon="inbox"
          tone={totals?.urgentTickets ? "danger" : totals?.openTickets ? "warning" : "nodata"}
        />
      )}
    </div>
  );
}

function Condition({ machine }: { machine: MachineDetail }) {
  const dates = machine.conditionDates;
  const date = (value: string | null | undefined) => (
    <span className="machine-detail__date">
      Último cambio:{" "}
      {formatOperationalDate(value ?? null, machine.timezone ?? null, { dateOnly: true })}
    </span>
  );
  return (
    <Card title="Condición">
      <div className="machine-detail__condition">
        <MachineTriad
          operational={machine.operational_status}
          technical={machine.technical_status ?? null}
          sanitary={machine.sanitary_status ?? null}
          emptyLabel="Sin registro"
          details={{
            operational: { date: date(dates?.operational.changedAt) },
            technical: { label: "Condición técnica", date: date(dates?.technical.changedAt) },
            sanitary: { label: "Condición sanitaria", date: date(dates?.sanitary.changedAt) },
          }}
        />
        <div>
          <StatusTag tone={machine.publication_status === "published" ? "success" : "nodata"}>
            Publicación:{" "}
            {machine.publication_status ? PUBLICATION[machine.publication_status] : "Sin registro"}
          </StatusTag>
          {date(dates?.publication.changedAt)}
        </div>
      </div>
    </Card>
  );
}
