"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { downloadSessionSchema, ticketSchema } from "@ice24/contracts";
import {
  Button,
  ButtonLink,
  Card,
  DetailLayout,
  LiveRegion,
  PageWidth,
  StatusPanel,
  StatusTag,
  TextField,
} from "@ice24/ui";
import { request, toFailure, type Failure } from "../../components/system-state/failure";
import { ServiceState } from "../../components/system-state/service-state";
import { useRestoreFocus } from "../../components/use-restore-focus";
import { useAccountAccess } from "../account-shell/access-provider";
import { discardUnsavedChanges, useUnsavedChanges } from "../context/unsaved-changes";
import { MaintenanceNavigation } from "../maintenance/maintenance-navigation";
import { maintenanceReturn } from "../maintenance/detail-navigation";
import { FROM_PARAM, withOrigin } from "../navigation/deep-links";
import { RETURN_FOCUS_PARAM, ReturnLink, rowLinkId } from "../navigation/return-focus";
import {
  EVENT_LABELS,
  PRIORITIES,
  ticketDate,
  ticketDetailViewSchema,
  ticketEventReason,
  ticketReturnHref,
  ticketState,
  type TicketsAccess,
} from "./model";

function TicketPhoto({
  id,
  index,
  contextId,
  csrfToken,
  online,
}: {
  id: string;
  index: number;
  contextId: string;
  csrfToken: string;
  online: boolean;
}) {
  const [photo, setPhoto] = useState<string>();
  const [failure, setFailure] = useState<Failure>();
  const [busy, setBusy] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const objectUrl = useRef<string | undefined>(undefined);
  useEffect(
    () => () => {
      controller.current?.abort();
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    },
    [],
  );
  async function open() {
    if (busy || !online) return;
    setBusy(true);
    setFailure(undefined);
    const task = new AbortController();
    controller.current = task;
    try {
      const form = new FormData();
      form.set("csrfToken", csrfToken);
      form.set("key", crypto.randomUUID());
      form.set("purpose", "Consultar foto del reporte de mantenimiento");
      const response = await request(
        `/api/files/${id}/download`,
        {
          method: "POST",
          body: form,
          headers: { "x-ice24-workspace-context": contextId },
          signal: task.signal,
        },
        "No fue posible autorizar la foto.",
      );
      const session = downloadSessionSchema.parse(await response.json());
      // Keep the signed URL out of the DOM/storage. Only a validated raster blob is displayed.
      const bytes = await request(
        session.url,
        { signal: task.signal, referrerPolicy: "no-referrer" },
        "No fue posible abrir la foto.",
      );
      const blob = await bytes.blob();
      if (
        !["image/jpeg", "image/png", "image/webp"].includes(blob.type) ||
        blob.size > 10 * 1024 * 1024
      )
        throw new Error("Formato no compatible");
      if (task.signal.aborted) return;
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
      objectUrl.current = URL.createObjectURL(blob);
      setPhoto(objectUrl.current);
    } catch (cause) {
      if (!task.signal.aborted)
        setFailure(
          toFailure(
            cause,
            "No fue posible mostrar la foto. Consulta el archivo para revisar su estado.",
          ),
        );
    } finally {
      if (!task.signal.aborted) setBusy(false);
    }
  }
  return (
    <Card title={`Foto ${index + 1}`} titleAs="h3" padding="md" className="uxd-tickets__photo">
      {photo ? (
        <figure>
          {/* eslint-disable-next-line @next/next/no-img-element -- private raster blob, never an external storage URL */}
          <img src={photo} alt={`Foto ${index + 1} del reporte de falla`} />
        </figure>
      ) : (
        <p>Evidencia privada del reporte.</p>
      )}
      <Button
        variant="secondary"
        icon="document"
        loading={busy}
        disabled={!online}
        onClick={() => void open()}
      >
        {photo ? "Actualizar foto" : "Ver foto"} {index + 1}
      </Button>
      <ButtonLink variant="tertiary" href={`/files?fileId=${id}`}>
        Consultar archivo {index + 1}
      </ButtonLink>
      {failure && <ServiceState {...failure} />}
    </Card>
  );
}

export function TicketDetailScreen({
  id,
  contextId,
  csrfToken,
  permissions,
  demoOffline = false,
}: TicketsAccess & { id: string }) {
  const params = useSearchParams();
  const access = useAccountAccess();
  const [detail, setDetail] = useState<ReturnType<typeof ticketDetailViewSchema.parse>>();
  const [loading, setLoading] = useState(!demoOffline);
  const [failure, setFailure] = useState<Failure | undefined>(
    demoOffline
      ? { kind: "offline", message: "Necesitas conexión para consultar el ticket.", status: 0 }
      : undefined,
  );
  const [actionFailure, setActionFailure] = useState<Failure>();
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [notice, setNotice] = useState("");
  const rememberFocus = useRestoreFocus(busy);
  const replay = useRef<{ payload: string; key: string } | null>(null);
  const fromOrder = params.get("fromOrder");
  const headers = { "x-ice24-workspace-context": contextId };
  useUnsavedChanges(dirty);
  useEffect(() => {
    if (demoOffline) return;
    const controller = new AbortController();
    const origin = fromOrder ? `?fromOrder=${encodeURIComponent(fromOrder)}` : "";
    request(
      `/api/tickets/${id}${origin}`,
      { headers: { "x-ice24-workspace-context": contextId }, signal: controller.signal },
      "No fue posible abrir el ticket.",
    )
      .then((response) => response.json())
      .then(ticketDetailViewSchema.parse)
      .then((data) => {
        if (!controller.signal.aborted) {
          setDetail(data);
          setFailure(undefined);
        }
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted)
          setFailure(toFailure(cause, "No fue posible abrir el ticket."));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [contextId, id, fromOrder, attempt, demoOffline]);
  const refresh = () => {
    if (demoOffline) {
      window.location.reload();
      return;
    }
    setLoading(true);
    setAttempt((value) => value + 1);
  };
  const ticket = detail?.ticket;
  const mayWrite = access.canWrite && permissions.includes("maintenance.tickets-edit");
  const canDiagnose = mayWrite && ticket?.state === "pending_assignment" && !ticket.workOrderId;
  const canAssign =
    access.canWrite &&
    permissions.includes("maintenance.orders-assign") &&
    ticket?.state === "pending_assignment" &&
    !ticket.workOrderId;
  async function diagnose(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canDiagnose || !ticket || !detail || !access.online || busy) return;
    rememberFocus();
    const values = new FormData(event.currentTarget);
    const payload = JSON.stringify({
      diagnosis: values.get("diagnosis"),
      reason: values.get("reason"),
    });
    if (replay.current?.payload !== payload) replay.current = { payload, key: crypto.randomUUID() };
    const form = new FormData();
    form.set("data", payload);
    form.set("csrfToken", csrfToken);
    form.set("key", replay.current.key);
    form.set("version", String(ticket.rowVersion));
    setBusy(true);
    setActionFailure(undefined);
    setNotice("");
    try {
      const response = await request(
        `/api/tickets/${id}/diagnosis`,
        { method: "POST", headers, body: form },
        "No fue posible guardar el diagnóstico. Conservamos tus datos.",
      );
      const updated = ticketSchema.parse(await response.json());
      setDetail({
        ...detail,
        ticket: { ...ticket, ...updated },
        events: [
          ...detail.events,
          {
            id: crypto.randomUUID(),
            operation: "TicketDiagnosed",
            occurredAt: new Date().toISOString(),
            reason: String(values.get("reason")),
            diagnosis: updated.diagnosis,
          },
        ],
      });
      replay.current = null;
      setDirty(false);
      discardUnsavedChanges();
      setNotice("Diagnóstico guardado.");
    } catch (cause) {
      const error = toFailure(
        cause,
        "No fue posible guardar el diagnóstico. Conservamos tus datos.",
      );
      if (error.kind === "read_only") access.markReadOnly();
      setActionFailure(error);
    } finally {
      setBusy(false);
    }
  }
  const zone = detail?.timeZone ?? "America/Mexico_City";
  const origin = maintenanceReturn(
    params.get(FROM_PARAM) ?? params.get("volver"),
    detail?.originOrder && permissions.includes("maintenance.orders-read")
      ? `/maintenance/work-orders/${detail.originOrder.id}`
      : ticketReturnHref(params.get("volver")),
  );
  const originParams = new URLSearchParams(params.toString());
  originParams.delete(RETURN_FOCUS_PARAM);
  const currentHref = `/maintenance/tickets/${id}${originParams.size ? `?${originParams}` : ""}`;
  const assignmentHref =
    canAssign && access.online
      ? withOrigin(`/maintenance/work-orders/new?sourceType=ticket&sourceId=${id}`, currentHref)
      : undefined;
  return (
    <PageWidth
      as="main"
      variant="full"
      id="main-content"
      aria-label="Detalle del ticket"
      data-page-ready={String(!loading)}
      data-page-breadcrumbs="true"
      className="uxd-tickets"
    >
      <DetailLayout
        operational
        title="Detalle del ticket"
        identifier={ticket?.folio}
        breadcrumbs={[
          { label: "Mantenimiento", href: "/maintenance" },
          {
            label: "Tickets",
            href: ticketReturnHref(params.get(FROM_PARAM) ?? params.get("volver")),
          },
          { label: ticket?.folio ?? "Detalle" },
        ]}
        backLink={<ReturnLink href={origin.href} linkId={rowLinkId(id)} listName={origin.label} />}
        statuses={
          ticket && (
            <>
              <StatusTag tone={ticketState(ticket).tone}>{ticketState(ticket).label}</StatusTag>
              <StatusTag tone={PRIORITIES[ticket.priority].tone}>
                Prioridad {PRIORITIES[ticket.priority].label.toLowerCase()}
              </StatusTag>
              {!mayWrite && access.online && (
                <span className="uxd-tickets__mode">
                  <strong>Consulta de ticket</strong> · Puedes consultar el reporte y su
                  seguimiento.
                </span>
              )}
            </>
          )
        }
        actions={
          ticket?.workOrderId && permissions.includes("maintenance.orders-read") ? (
            <ButtonLink
              variant="primary"
              icon="document"
              id={rowLinkId(ticket.workOrderId)}
              data-row-link="true"
              href={withOrigin(`/maintenance/work-orders/${ticket.workOrderId}`, currentHref)}
            >
              Ver orden de trabajo
            </ButtonLink>
          ) : assignmentHref ? (
            <ButtonLink
              variant="primary"
              icon="user-plus"
              id={rowLinkId("new-order")}
              data-row-link
              href={assignmentHref}
            >
              Asignar técnico
            </ButtonLink>
          ) : null
        }
        navigation={<MaintenanceNavigation current="tickets" />}
        banner={
          <>
            {!loading && !failure && !access.online && (
              <StatusPanel title="Sin conexión" tone="info">
                <p>Puedes consultar la información visible. Los cambios requieren conexión.</p>
              </StatusPanel>
            )}
          </>
        }
        status={
          loading ? (
            <ServiceState kind="loading" title="Cargando ticket" skeleton="list" />
          ) : failure ? (
            <ServiceState {...failure} onRetry={refresh} />
          ) : undefined
        }
        summary={
          ticket && (
            <div className="uxd-tickets__stack">
              <Card title="Descripción de la falla">
                <p className="uxd-tickets__description">{ticket.description}</p>
                <dl className="uxd-tickets__data">
                  <div>
                    <dt>Máquina</dt>
                    <dd>
                      <ButtonLink variant="tertiary" href={`/machines/${ticket.machineId}`}>
                        {ticket.machineCode}
                      </ButtonLink>
                    </dd>
                  </div>
                  <div>
                    <dt>Sucursal</dt>
                    <dd>{ticket.branchName ?? "Sin registro"}</dd>
                  </div>
                  <div>
                    <dt>Sistema</dt>
                    <dd>{ticket.systemName}</dd>
                  </div>
                  {ticket.componentName && (
                    <div>
                      <dt>Componente</dt>
                      <dd>{ticket.componentName}</dd>
                    </div>
                  )}
                  <div>
                    <dt>Reportado por</dt>
                    <dd>{ticket.reportedBy?.name ?? "Sin registro"}</dd>
                  </div>
                  <div>
                    <dt>Fecha del reporte</dt>
                    <dd>{ticketDate(ticket.createdAt, zone)}</dd>
                  </div>
                  {ticket.resolvedAt && (
                    <div>
                      <dt>Resuelto</dt>
                      <dd>{ticketDate(ticket.resolvedAt, zone)}</dd>
                    </div>
                  )}
                </dl>
              </Card>
              <Card
                title="Fotos del reporte"
                description={
                  ticket.evidenceIds.length
                    ? "Las fotos requieren permiso de consulta y verificación del archivo."
                    : undefined
                }
              >
                {!ticket.evidenceIds.length ? (
                  <p>Sin fotos adjuntas. Las fotos se adjuntan al reportar la falla.</p>
                ) : !permissions.includes("files.read") ? (
                  <p>No tienes permiso para consultar las fotos.</p>
                ) : (
                  <div className="uxd-tickets__photos">
                    {ticket.evidenceIds.map((fileId, index) => (
                      <TicketPhoto
                        key={fileId}
                        id={fileId}
                        index={index}
                        contextId={contextId}
                        csrfToken={csrfToken}
                        online={access.online}
                      />
                    ))}
                  </div>
                )}
              </Card>

              <Card title="Diagnóstico">
                <p className="uxd-tickets__description">
                  {ticket.diagnosis ?? "Falta registrar el diagnóstico."}
                </p>
                {canDiagnose && (
                  <form onSubmit={(event) => void diagnose(event)} onChange={() => setDirty(true)}>
                    <fieldset disabled={!access.online || busy}>
                      <legend>Actualización con historial</legend>
                      <label htmlFor="ticket-diagnosis">Diagnóstico</label>
                      <textarea
                        id="ticket-diagnosis"
                        name="diagnosis"
                        minLength={10}
                        maxLength={4000}
                        required
                        defaultValue={ticket.diagnosis ?? ""}
                      />
                      <TextField
                        label="Motivo de la actualización"
                        name="reason"
                        minLength={5}
                        maxLength={1000}
                        required
                      />
                      <Button variant="secondary" icon="save" type="submit" loading={busy}>
                        Guardar diagnóstico
                      </Button>
                    </fieldset>
                  </form>
                )}
                <LiveRegion role="status">{notice}</LiveRegion>
                {actionFailure && <ServiceState {...actionFailure} />}
              </Card>
              <Card title="Técnico y orden">
                <div className="uxd-tickets__assignment">
                  <p>
                    {ticket.assignedTo
                      ? `Asignado a ${ticket.assignedTo.name}`
                      : "Sin técnico asignado."}
                  </p>
                  {!ticket.assignedTo && assignmentHref && (
                    <ButtonLink
                      variant="secondary"
                      icon="user-plus"
                      href={assignmentHref}
                      aria-label="Asignar técnico a este ticket"
                    >
                      Asignar técnico
                    </ButtonLink>
                  )}
                </div>
                {ticket.workOrderId ? (
                  <p>{ticket.workOrderFolio ?? "Orden vinculada"}</p>
                ) : (
                  <p>Este ticket todavía no tiene una orden de trabajo.</p>
                )}
              </Card>
              <Card title="Seguimiento cronológico">
                {!detail.events.length && <p>Aún no hay seguimiento registrado.</p>}
                <ol className="maintenance-timeline">
                  {detail.events.map((event) => (
                    <li key={event.id}>
                      <h3>{EVENT_LABELS[event.operation] ?? "Seguimiento actualizado"}</h3>
                      <time dateTime={event.occurredAt}>{ticketDate(event.occurredAt, zone)}</time>
                      {event.actorName && <p>{event.actorName}</p>}
                      {event.reason && <p>{ticketEventReason(event.operation, event.reason)}</p>}
                      {event.diagnosis && <p>{event.diagnosis}</p>}
                    </li>
                  ))}
                </ol>
              </Card>
            </div>
          )
        }
      />
    </PageWidth>
  );
}
