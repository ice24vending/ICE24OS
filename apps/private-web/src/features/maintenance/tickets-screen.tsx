"use client";
import { Breadcrumbs, LiveRegion, PageHeader, PageWidth } from "@ice24/ui";
import { MaintenanceNavigation } from "./maintenance-navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { Button, ButtonLink, Card, Select, SystemState, type SystemStateKind } from "@ice24/ui";
import {
  ticketOptionsSchema,
  ticketSchema,
  ticketPrioritySchema,
  type Ticket,
} from "@ice24/contracts";
import { useAccountAccess } from "../account-shell/access-provider";
import { useUnsavedChanges, discardUnsavedChanges } from "../context/unsaved-changes";
import { FileUploader } from "../files/uploader";
import { request, toFailure } from "../../components/system-state/failure";
import { useRestoreFocus } from "../../components/use-restore-focus";
import { withOrigin } from "../navigation/deep-links";
import { ReturnLink, rowLinkId } from "../navigation/return-focus";
import { MaintenanceMachineFilter } from "./machine-filter";

const noChanges = () => () => undefined;
const clientReady = () => true;
const serverReady = () => false;

export const TICKET_PRIORITIES = {
  low: "Baja — puede esperar sin afectar el servicio",
  normal: "Normal — falla parcial que requiere revisión",
  high: "Alta — afecta la producción o el servicio",
  critical: "Crítica — riesgo o máquina detenida",
};
export interface TicketsScreenProps {
  contextId: string;
  csrfToken: string;
  canCreate: boolean;
  canUpload: boolean;
  machines: readonly { id: string; label: string }[];
  selectedMachine?: string | undefined;
  failure?: SystemStateKind | undefined;
  readOnly?: boolean;
  returnHref?: string;
  returnLabel?: string;
}
export function TicketsScreen(props: TicketsScreenProps) {
  const access = useAccountAccess();
  const hydrated = useSyncExternalStore(noChanges, clientReady, serverReady);
  const [machineId, setMachineId] = useState(
    props.machines.some((machine) => machine.id === props.selectedMachine)
      ? props.selectedMachine!
      : "",
  );
  const [priority, setPriority] = useState<keyof typeof TICKET_PRIORITIES>("normal");
  const [systemId, setSystemId] = useState("");
  const [description, setDescription] = useState("");
  const [options, setOptions] = useState<{
    systems: { id: string; name: string }[];
    components: { id: string; name: string }[];
  }>({ systems: [], components: [] });
  const [optionsMachine, setOptionsMachine] = useState("");
  const [evidenceIds, setEvidenceIds] = useState<string[]>([]);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const rememberFocus = useRestoreFocus(busy);
  const [uploadBusy, setUploadBusy] = useState(false);
  const [loadingOptions, setLoadingOptions] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<Ticket | null>(null);
  const attempt = useRef<{ payload: string; key: string } | null>(null);
  const latest = useRef(0);
  useUnsavedChanges(dirty || uploadBusy);
  const online = access.online;
  const blocked = !hydrated || busy || uploadBusy || !online || props.readOnly || !access.canWrite;
  const missing = !machineId
    ? "Elige primero la máquina"
    : optionsMachine !== machineId
      ? "Espera a que carguen los sistemas"
      : !systemId
        ? "Elige el sistema"
        : description.trim().length < 10
          ? "Describe la falla (mínimo 10 caracteres)"
          : "";
  const headers = { "x-ice24-workspace-context": props.contextId };
  const returnHref = props.returnHref ?? "/maintenance/tickets";
  async function loadOptions(id: string) {
    setSystemId("");
    const generation = ++latest.current;
    setOptionsMachine("");
    setLoadingOptions(true);
    setError("");
    try {
      const result = await request(
        `/api/tickets/options/${id}`,
        { headers },
        "No fue posible cargar los sistemas. Intenta de nuevo.",
      );
      const next = ticketOptionsSchema.parse(await result.json());
      if (generation === latest.current) {
        setOptions(next);
        setOptionsMachine(id);
      }
    } catch (cause) {
      if (generation === latest.current)
        setError(toFailure(cause, "No fue posible consultar los sistemas.").message);
    } finally {
      if (generation === latest.current) setLoadingOptions(false);
    }
  }
  // A machine chosen before opening the form (its record, a link) loads its systems once by
  // itself; the button stays only to retry a failed load (UXD-28).
  const preselected = useRef(machineId);
  useEffect(() => {
    if (!hydrated || !online || !preselected.current) return;
    const id = preselected.current;
    preselected.current = "";
    void loadOptions(id);
    // loadOptions is recreated each render; this runs once, after hydration.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, online]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (blocked || missing || !props.canCreate) return;
    rememberFocus();
    const values = new FormData(event.currentTarget);
    const data = {
      machineId,
      systemId: values.get("systemId"),
      componentId: values.get("componentId") || null,
      priority: values.get("priority"),
      description: values.get("description"),
      evidenceIds,
      activityId: null,
    };
    const payload = JSON.stringify(data);
    if (!attempt.current || attempt.current.payload !== payload)
      attempt.current = { payload, key: crypto.randomUUID() };
    const form = new FormData();
    form.set("data", payload);
    form.set("csrfToken", props.csrfToken);
    form.set("key", attempt.current.key);
    setBusy(true);
    setError("");
    try {
      const response = await request(
        "/api/tickets",
        { method: "POST", headers, body: form },
        "No fue posible guardar. Tus datos siguen en el formulario.",
      );
      const ticket = ticketSchema.parse(await response.json());
      setDirty(false);
      discardUnsavedChanges();
      attempt.current = null;
      setSaved(ticket);
    } catch (cause) {
      const failure = toFailure(cause, "No fue posible guardar. Conservamos tus datos.");
      if (failure.kind === "read_only") access.markReadOnly();
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <PageWidth
      as="main"
      variant="full"
      id="main-content"
      className="ids-layout tickets-screen"
      aria-busy={!hydrated || undefined}
      data-page-ready={hydrated ? "true" : "false"}
      data-page-breadcrumbs="true"
    >
      <Breadcrumbs
        className="ids-detail-layout__crumbs--with-back"
        items={[
          { label: "Mantenimiento", href: "/maintenance" },
          {
            label: "Tickets",
            href:
              !props.returnLabel || props.returnLabel === "tickets"
                ? returnHref
                : "/maintenance/tickets",
          },
          { label: "Reportar falla" },
        ]}
      />
      <PageHeader
        title="Reportar una falla"
        description="Reporta una falla y consulta su diagnóstico y seguimiento."
        navigation={<MaintenanceNavigation current="tickets" />}
        backLink={
          <ReturnLink
            href={returnHref}
            listName={props.returnLabel ?? "tickets"}
            linkId={rowLinkId(saved?.id ?? "new-ticket")}
          />
        }
      />
      {props.failure ? (
        <SystemState
          kind={props.failure}
          title={
            props.failure === "forbidden"
              ? "Tickets no disponibles en este contexto"
              : "No fue posible cargar los tickets"
          }
          message="Revisa tu conexión y el contexto. Si el módulo está deshabilitado, solicita su habilitación al administrador."
        />
      ) : (
        <>
          {(!online || props.readOnly || !access.canWrite) && (
            <SystemState
              kind={!online ? "offline" : "read_only"}
              title={!online ? "Necesitas conexión para reportar" : "Cuenta en modo lectura"}
              message="Puedes consultar la información ya visible. La creación y los cambios requieren conexión y una cuenta habilitada; este formulario no guarda datos offline."
            />
          )}
          {/* Read once by the alert; moving focus here too made NVDA read it twice (SR-03). */}
          <LiveRegion role="alert" data-announcement="ticket-error">
            {error}
          </LiveRegion>
          {saved ? (
            <Card>
              <h2>Ticket registrado: {saved.folio}</h2>
              <p>Pendiente de asignación. La evidencia seguirá protegida mientras se verifica.</p>
              <ButtonLink
                icon="document"
                variant="secondary"
                href={withOrigin(`/maintenance/tickets/${saved.id}`, returnHref)}
              >
                Ver ticket
              </ButtonLink>
            </Card>
          ) : !props.canCreate ? (
            <SystemState
              kind="read_only"
              title="Consulta de tickets"
              message="Con tu rol puedes consultar tickets, pero no crearlos"
            />
          ) : (
            <div className="tickets-screen__body">
              <div className="tickets-screen__form">
                <Card title="Máquina" description="Busca y selecciona la máquina del reporte.">
                  <MaintenanceMachineFilter
                    value={machineId}
                    readOnly={Boolean(blocked) || evidenceIds.length > 0}
                    clearLabel="Quitar máquina"
                    options={props.machines.map((machine) => ({
                      value: machine.id,
                      label: machine.label,
                    }))}
                    onValueChange={(value) => {
                      setMachineId(value);
                      setDirty(true);
                      if (value) void loadOptions(value);
                      else {
                        ++latest.current;
                        setOptionsMachine("");
                        setSystemId("");
                        setLoadingOptions(false);
                      }
                    }}
                  />
                  {!props.machines.length && <p>No hay máquinas disponibles en este contexto.</p>}
                  {machineId && optionsMachine !== machineId && (
                    <Button
                      icon="refresh"
                      variant="secondary"
                      aria-busy={loadingOptions}
                      disabled={blocked || loadingOptions}
                      onClick={() => void loadOptions(machineId)}
                    >
                      {loadingOptions ? "Cargando sistemas…" : "Reintentar cargar sistemas"}
                    </Button>
                  )}
                  {evidenceIds.length > 0 && (
                    <p>La máquina queda fija para conservar la asociación de las fotos.</p>
                  )}
                </Card>
                <Card title="Falla">
                  <form
                    id="ticket-report"
                    onSubmit={(e) => void submit(e)}
                    onChange={() => setDirty(true)}
                    className="ticket-form"
                  >
                    {!machineId && <p id="ticket-machine-help">Elige primero la máquina</p>}
                    <fieldset
                      aria-describedby={!machineId ? "ticket-machine-help" : undefined}
                      disabled={blocked || optionsMachine !== machineId || !machineId}
                    >
                      <legend>Datos del reporte</legend>
                      <Select
                        label="Sistema"
                        id="ticket-system"
                        name="systemId"
                        required
                        value={systemId}
                        onChange={(event) => setSystemId(event.target.value)}
                        key={optionsMachine}
                        options={[
                          { value: "", label: "Selecciona un sistema" },
                          ...options.systems.map((item) => ({ value: item.id, label: item.name })),
                        ]}
                      />
                      <Select
                        label="Componente (opcional)"
                        id="ticket-component"
                        name="componentId"
                        options={[
                          { value: "", label: "Sin componente identificado" },
                          ...options.components.map((item) => ({
                            value: item.id,
                            label: item.name,
                          })),
                        ]}
                      />
                      <Select
                        label="Prioridad"
                        id="ticket-priority"
                        name="priority"
                        value={priority}
                        onChange={(event) =>
                          setPriority(ticketPrioritySchema.parse(event.target.value))
                        }
                        aria-describedby="ticket-priority-help"
                        options={Object.entries(TICKET_PRIORITIES).map(([value, label]) => ({
                          value,
                          label: label.split(" — ")[0]!,
                        }))}
                      />
                      <p id="ticket-priority-help">{TICKET_PRIORITIES[priority]}</p>
                      <label htmlFor="ticket-description">¿Qué falla observaste?</label>
                      <textarea
                        id="ticket-description"
                        name="description"
                        minLength={10}
                        maxLength={4000}
                        required
                        aria-describedby="ticket-description-help"
                        value={description}
                        onChange={(event) => setDescription(event.target.value)}
                      />
                      <p id="ticket-description-help">
                        Describe los síntomas y cuándo ocurrieron. Entre 10 y 4000 caracteres.
                      </p>
                    </fieldset>
                  </form>
                </Card>
                <Card title="Fotos" description="Agrega evidencia de la falla si la tienes.">
                  <p id="ticket-evidence-help">
                    Fotos opcionales: JPEG o PNG, hasta 10 MB cada una y un máximo de 10 fotos. Solo
                    se vinculan cargas confirmadas; se descargan después de la verificación
                    antivirus.
                  </p>
                  {!machineId ? (
                    <p>Selecciona una máquina para adjuntar fotos.</p>
                  ) : !props.canUpload ? (
                    <p>
                      No tienes permiso para adjuntar fotos. Puedes reportar la falla sin ellas.
                    </p>
                  ) : evidenceIds.length < 10 ? (
                    <div aria-describedby="ticket-evidence-help">
                      <FileUploader
                        enhancedControls
                        key={machineId}
                        contextId={props.contextId}
                        csrfToken={props.csrfToken}
                        fixedPurpose="machine_photo"
                        onBusyChange={setUploadBusy}
                        resources={[
                          {
                            type: "machine",
                            id: machineId,
                            label:
                              props.machines.find((machine) => machine.id === machineId)?.label ??
                              "Máquina",
                          },
                        ]}
                        onUploaded={(id) => {
                          setEvidenceIds((current) => [...current, id]);
                          setDirty(true);
                        }}
                      />
                    </div>
                  ) : (
                    <p>Alcanzaste el máximo de 10 fotos por reporte.</p>
                  )}
                  <LiveRegion role="status">
                    {evidenceIds.length > 0
                      ? `${evidenceIds.length} evidencia(s) vinculada(s).`
                      : ""}
                  </LiveRegion>
                </Card>
                <div className="tickets-screen__actions">
                  <Button
                    icon="plus"
                    variant="primary"
                    type="submit"
                    form="ticket-report"
                    disabled={blocked || Boolean(missing)}
                  >
                    {busy ? "Guardando…" : missing || "Reportar falla"}
                  </Button>
                </div>
              </div>
              <aside className="tickets-screen__summary" aria-label="Resumen del reporte">
                <Card title="Tu reporte">
                  <dl>
                    <div>
                      <dt>Máquina</dt>
                      <dd>
                        {props.machines.find((machine) => machine.id === machineId)?.label ??
                          "Sin seleccionar"}
                      </dd>
                    </div>
                    <div>
                      <dt>Sistema</dt>
                      <dd>
                        {options.systems.find((system) => system.id === systemId)?.name ??
                          "Sin seleccionar"}
                      </dd>
                    </div>
                    <div>
                      <dt>Prioridad</dt>
                      <dd>{TICKET_PRIORITIES[priority].split(" — ")[0]}</dd>
                    </div>
                    <div>
                      <dt>Fotos confirmadas</dt>
                      <dd>{evidenceIds.length} de 10 como máximo</dd>
                    </div>
                  </dl>
                  <p>
                    Al reportar, se genera un ticket pendiente de asignación para dar seguimiento a
                    la falla.
                  </p>
                </Card>
              </aside>
            </div>
          )}
        </>
      )}
    </PageWidth>
  );
}
