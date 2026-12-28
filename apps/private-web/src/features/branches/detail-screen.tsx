"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { maintenancePageSchema, type BranchDetail, type ScheduledActivity } from "@ice24/contracts";
import {
  Banner,
  Button,
  ButtonLink,
  Card,
  DetailLayout,
  PageWidth,
  StatusTag,
  Table,
} from "@ice24/ui";
import { ServiceState } from "../../components/system-state/service-state";
import { toFailure, type Failure } from "../../components/system-state/failure";
import type { EquipmentClient } from "../equipment/configuration-client";
import { SECTION_PARAM } from "../machines/detail-model";
import { FROM_PARAM, withOrigin } from "../navigation/deep-links";
import { timeZoneLabel } from "../profile/model";
import { formatOperationalDate } from "../shared/operational-time";
import { ReturnLink, rowLinkId } from "../navigation/return-focus";
import { BranchForm } from "./branch-form";
import { BranchMap } from "./branch-map";
import { BranchStatus } from "./list-screen";
import { branchReturn, OPERATION } from "./model";

const formatCoordinate = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 6 }).format;

function Maintenance({
  id,
  client,
  machineHref,
}: {
  id: string;
  client: EquipmentClient;
  machineHref: (machineId: string, section?: string) => string;
}) {
  const [rows, setRows] = useState<ScheduledActivity[]>([]);
  const [loading, setLoading] = useState(true);
  const [failure, setFailure] = useState<Failure>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setFailure(undefined);
      try {
        const items: ScheduledActivity[] = [];
        let cursor: string | null = null;
        do {
          const query = new URLSearchParams({
            branchId: id,
            period: "next7days",
            limit: "100",
            ...(cursor ? { cursor } : {}),
          });
          const page = maintenancePageSchema.parse(
            await client.get(`maintenance/activities?${query}`),
          );
          items.push(...page.items);
          cursor = page.nextCursor;
        } while (cursor && active);
        // Relative activity lists also include pending backlog; this card promises future dates.
        const now = Date.now();
        if (active)
          setRows(
            items
              .filter((row) => row.dueAt && Date.parse(row.dueAt) > now)
              .sort((a, b) => (a.dueAt ?? "").localeCompare(b.dueAt ?? "")),
          );
      } catch (error) {
        if (active) setFailure(toFailure(error, "No fue posible cargar los mantenimientos."));
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [attempt, client, id]);
  return (
    <Card
      title="Próximos mantenimientos"
      description="Actividades previstas para los próximos siete días."
    >
      {loading ? (
        <ServiceState kind="loading" />
      ) : failure ? (
        <ServiceState {...failure} onRetry={() => setAttempt((value) => value + 1)} />
      ) : !rows.length ? (
        <ServiceState
          kind="empty"
          title="Sin mantenimientos próximos"
          message="No hay actividades programadas para los próximos siete días."
        />
      ) : (
        <Table
          caption="Próximos mantenimientos de la sucursal"
          captionHidden
          columns={[
            { id: "name", header: "Actividad", cell: (row) => row.name, mobile: "title" },
            { id: "machine", header: "Máquina", cell: (row) => row.machineCode },
            {
              id: "date",
              header: "Fecha prevista",
              // The list only keeps rows with a future date.
              cell: (row) => formatOperationalDate(row.dueAt, row.timezone, { dateOnly: true }),
            },
          ]}
          rows={rows}
          getRowId={(row) => row.id}
          getRowHref={(row) => machineHref(row.machineId, "calendar")}
          getRowLabel={(row) => `${row.machineName}: ${row.name}`}
          rowLinkLabel="Ver máquina"
        />
      )}
    </Card>
  );
}
function Facts({
  title,
  facts,
  children,
}: {
  title: string;
  facts: Record<string, React.ReactNode>;
  children?: React.ReactNode;
}) {
  return (
    <Card title={title}>
      <dl className="branches-data">
        {Object.entries(facts).map(([key, value]) => (
          <div key={key}>
            <dt>{key}</dt>
            <dd>{value || "Sin capturar"}</dd>
          </div>
        ))}
      </dl>
      {children}
    </Card>
  );
}
export function BranchDetailScreen({
  detail,
  create,
  impact,
  canEdit,
  loading,
  failure,
  client,
  refresh,
}: {
  detail?: BranchDetail | undefined;
  create: boolean;
  impact?: React.ReactNode;
  canEdit: boolean;
  loading: boolean;
  failure?: Failure | undefined;
  client: EquipmentClient;
  refresh: () => void;
}) {
  const params = useSearchParams();
  const router = useRouter();
  // `origen` is the name this link used before UXD-22; saved links keep working.
  const back = branchReturn(params.get(FROM_PARAM) ?? params.get("origen"));
  // Machines return to this branch, which in turn still knows its own list.
  const machineHref = (machineId: string, section?: string) =>
    withOrigin(
      `/machines/${machineId}${section ? `?${SECTION_PARAM}=${section}` : ""}`,
      withOrigin(`/branches/${detail?.branch.id}`, back),
    );
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState("");
  const editButton = useRef<HTMLButtonElement>(null);
  const returnToEdit = useRef(false);
  // Closing the editor unmounts the focused control: return to «Editar», as the machine record does.
  useEffect(() => {
    if (editing || !returnToEdit.current) return;
    returnToEdit.current = false;
    const main = document.getElementById("main-content");
    if (editButton.current) editButton.current.focus();
    else if (main) {
      main.tabIndex = -1;
      main.focus();
    }
  }, [editing]);
  const closeEditor = () => {
    returnToEdit.current = true;
    setEditing(false);
  };
  const branch = detail?.branch;
  const title = create ? "Nueva sucursal" : (branch?.data.name ?? "Detalle de sucursal");
  return (
    <PageWidth
      as="main"
      variant={create || editing ? "reading" : "full"}
      id="main-content"
      aria-label={title}
      className="branches-screen"
      data-page-ready={String(!loading)}
      data-page-breadcrumbs="true"
    >
      <DetailLayout
        title={title}
        identifier={branch?.data.code}
        breadcrumbs={[{ label: "Sucursales", href: back }, { label: title }]}
        backLink={
          !create && branch ? (
            <ReturnLink href={back} linkId={rowLinkId(branch.id)} listName="Sucursales" />
          ) : undefined
        }
        description={
          branch &&
          `${[branch.data.city, branch.data.state].filter(Boolean).join(", ")} · ${detail!.machines.length} ${detail!.machines.length === 1 ? "máquina" : "máquinas"}`
        }
        statuses={branch && <BranchStatus row={branch} />}
        banner={
          branch?.status === "active" &&
          !editing &&
          !detail!.machines.length && (
            <Banner
              tone="warning"
              title="Falta vincular una máquina"
              actions={
                canEdit && (
                  <ButtonLink variant="secondary" icon="plus" href="/machines?pestana=requests">
                    Solicitar alta de máquina
                  </ButtonLink>
                )
              }
            >
              Esta sucursal todavía no tiene máquinas. ICE24 revisa y aprueba cada solicitud de
              alta.
            </Banner>
          )
        }
        actions={
          !create &&
          !editing &&
          canEdit && (
            <Button ref={editButton} icon="edit" onClick={() => setEditing(true)}>
              Editar
            </Button>
          )
        }
        status={
          loading ? (
            <ServiceState kind="loading" />
          ) : failure ? (
            <ServiceState {...failure} onRetry={refresh} />
          ) : create && !canEdit ? (
            <ServiceState
              kind="forbidden"
              title="Alta no disponible"
              message="Tu acceso actual permite consultar las sucursales, pero no crear una nueva."
            />
          ) : undefined
        }
        summary={
          <div className="branches-stack">
            <p role="status">{saved}</p>
            {create || editing ? (
              <BranchForm
                impact={create && canEdit ? impact : null}
                branch={branch}
                client={client}
                backHref={back}
                onCancel={create ? undefined : closeEditor}
                onSaved={(row) => {
                  setSaved("Sucursal guardada correctamente.");
                  if (!create) closeEditor();
                  if (create) router.replace(withOrigin(`/branches/${row.id}`, back));
                  else refresh();
                }}
              />
            ) : (
              branch && (
                <div className="branches-columns">
                  <div className="branches-stack">
                    <Card title="Máquinas de la sucursal">
                      <Table
                        caption="Máquinas de la sucursal"
                        captionHidden
                        rows={detail!.machines}
                        getRowId={(row) => row.id}
                        getRowHref={(row) => machineHref(row.id)}
                        getRowLabel={(row) => row.internal_name}
                        getRowLinkId={(row) => rowLinkId(row.id)}
                        rowLinkLabel="Ver máquina"
                        columns={[
                          {
                            id: "code",
                            header: "Código",
                            cell: (row) => row.machine_code,
                            mobile: "title",
                            sortValue: (row) => row.machine_code,
                          },
                          {
                            id: "name",
                            header: "Nombre",
                            cell: (row) => row.internal_name,
                            sortValue: (row) => row.internal_name,
                          },
                          {
                            id: "status",
                            header: "Estado operativo",
                            cell: (row) => (
                              <StatusTag tone={OPERATION[row.operational_status]?.tone ?? "nodata"}>
                                {(
                                  {
                                    available: "Disponible",
                                    off: "Apagada",
                                    maintenance: "En mantenimiento",
                                    out_of_service: "Fuera de servicio",
                                    suspended: "Suspendida",
                                  } as Record<string, string>
                                )[row.operational_status] ?? "Sin clasificar"}
                              </StatusTag>
                            ),
                          },
                        ]}
                        empty={
                          <ServiceState
                            kind="empty"
                            title="Sin máquinas"
                            message="Todavía no hay máquinas asignadas a esta sucursal."
                          />
                        }
                      />
                    </Card>
                    <Maintenance id={branch.id} client={client} machineHref={machineHref} />
                  </div>
                  <div className="branches-stack">
                    <Facts
                      title="Responsable y contacto"
                      facts={{
                        Responsable: branch.responsible,
                        "Teléfono público": branch.data.publicPhone,
                        "Horario de atención": branch.data.schedule,
                      }}
                    />
                    <Facts
                      title="Ubicación"
                      facts={{
                        Dirección: branch.data.address,
                        "Código postal": branch.data.postalCode,
                        Ciudad: branch.data.city,
                        "Entidad federativa": branch.data.state,
                        Coordenadas:
                          branch.data.latitude == null || branch.data.longitude == null ? (
                            <StatusTag tone="nodata">Ubicación pendiente</StatusTag>
                          ) : (
                            `${formatCoordinate(branch.data.latitude)}, ${formatCoordinate(branch.data.longitude)}`
                          ),
                      }}
                    >
                      {process.env.ICE24_BRANCH_MAPS_ENABLED === "1" &&
                        branch.data.longitude != null &&
                        branch.data.latitude != null && (
                          <BranchMap point={[branch.data.longitude, branch.data.latitude]} />
                        )}
                    </Facts>
                    <Facts
                      title="Datos administrativos"
                      facts={{
                        Nombre: branch.data.name,
                        Código: branch.data.code,
                        "Zona horaria": timeZoneLabel(branch.data.timezone),
                        "Temperatura de referencia":
                          branch.data.referenceTemperature === null
                            ? "Sin capturar"
                            : `${branch.data.referenceTemperature} °C`,
                        "Publicación del teléfono del propietario": branch.data.ownerPhonePublic
                          ? "Autorizada"
                          : "No autorizada",
                        Notas: branch.data.notes,
                      }}
                    />
                  </div>
                </div>
              )
            )}
          </div>
        }
      />
    </PageWidth>
  );
}
