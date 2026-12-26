"use client";

import { useCallback, useEffect, useState } from "react";
import { Button, ButtonLink, Dialog, Icon, Table, StatusTag } from "@ice24/ui";
import { recordDate, SECTION_PARAM } from "../machines/detail-model";
import { formatOperationalDate } from "../shared/operational-time";
import { nextSchedule, scheduleState, type MachineSchedule } from "./schedule-state";
import {
  createAccountCatalogEntrySchema,
  updateMachineComponentSchema,
  type EffectiveFrequency,
  type MachineComponentConfig,
  type MachineComponents,
  type MachineFrequencies,
  type ExecutionGuide,
} from "@ice24/contracts";
import { FailureError, toFailure, type Failure } from "../../components/system-state/failure";
import { ServiceState } from "../../components/system-state/service-state";
import type { EquipmentClient } from "./configuration-client";
import { ExecutionGuideEditor } from "./execution-guide-editor";
import {
  COMPONENT_ICONS,
  CatalogMetadataFields,
  ComponentIconView,
  readCatalogMetadata,
  type CatalogModel,
} from "./catalog-metadata";
import { useUnsavedChanges } from "../context/unsaved-changes";
import {
  ACTIVITY_TYPE_LABELS,
  NOTHING_TO_RESET,
  ORIGIN_LABELS,
  formatDate,
  formatFrequency,
  needsWarrantyWarning,
  readFrequency,
  sourceLabel,
  type ConfigurationMode,
  type FrequencyValue,
} from "./configuration-model";
import {
  ActionForm,
  ConfirmDialog,
  FrequencyFields,
  ModeNotice,
  SectionState,
  type ActionResult,
} from "./configuration-ui";

/** Catalog row of GET /v1/catalogs: official entries and the account's own (F4-18). */
export interface CatalogRow {
  id: string;
  kind?: string;
  status?: string;
  code?: string;
  scope?: "OFFICIAL" | "ACCOUNT";
  data?: Record<string, unknown>;
}
interface OwnActivity {
  code: string;
  name: string;
  category: string;
  defaultFrequency: FrequencyValue;
  checklist: { label: string }[];
  evidenceRules: { required: boolean; minimumFiles: number };
}
const activityOf = (row: CatalogRow | undefined) =>
  row?.data?.maintenanceActivity as OwnActivity | undefined;
const catalogName = (row: CatalogRow) => String(row.data?.name ?? row.code ?? row.id);

/** Loads one resource; keeps the previous data visible while reloading. */
export function useResource<T>(load: () => Promise<T>) {
  const [state, setState] = useState<{ data?: T; failure?: Failure }>({});
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let active = true;
    load().then(
      (data) => {
        if (active) setState({ data });
      },
      (cause: unknown) => {
        if (active)
          setState({ failure: toFailure(cause, "No fue posible cargar la información.") });
      },
    );
    return () => {
      active = false;
    };
  }, [load, tick]);
  const reload = useCallback(() => setTick((value) => value + 1), []);
  return { ...state, reload };
}

/** Pending RA-01-D1 confirmation: the user decides in the dialog; the form awaits the answer. */
export interface WarrantyQuestion {
  readonly activityName: string;
  readonly factory: readonly FrequencyValue[];
  readonly chosen: FrequencyValue;
  readonly scope: string;
  readonly resolve: (accepted: boolean) => void;
}
export function useWarrantyQuestion() {
  const [question, setQuestion] = useState<WarrantyQuestion>();
  const ask = useCallback(
    (
      activityName: string,
      factory: readonly FrequencyValue[],
      chosen: FrequencyValue,
      scope: string,
    ) =>
      new Promise<boolean>((resolve) =>
        setQuestion({
          activityName,
          factory,
          chosen,
          scope,
          resolve: (accepted) => {
            setQuestion(undefined);
            resolve(accepted);
          },
        }),
      ),
    [],
  );
  const dialog = question ? (
    <ConfirmDialog
      title="Advertencia: posible pérdida de garantía"
      acknowledgement="Entiendo que este cambio puede afectar la garantía y deseo continuar"
      confirmLabel="Aceptar y guardar"
      onConfirm={() => question.resolve(true)}
      onCancel={() => question.resolve(false)}
    >
      <p>
        Vas a cambiar <strong>{question.activityName}</strong> ({question.scope}) a cada{" "}
        <strong>{formatFrequency(question.chosen)}</strong>. El valor de fábrica de ICE24 es{" "}
        <strong>{question.factory.map((value) => formatFrequency(value)).join(" / ")}</strong>.
      </p>
      <p>
        ICE24 recomienda el valor de fábrica. Modificarlo puede provocar la pérdida de la garantía
        del equipo. La decisión queda registrada en la auditoría con tu usuario y la fecha. Puedes
        volver al valor de fábrica en cualquier momento con «Restablecer valores de fábrica».
      </p>
    </ConfirmDialog>
  ) : null;
  return { ask, dialog };
}

/** Sends a frequency change; asks for the warranty warning before or when the API requires it. */
export async function sendWithWarranty<T>(
  send: (acknowledged: boolean) => Promise<T>,
  warn: boolean,
  ask: () => Promise<boolean>,
): Promise<T | null> {
  if (warn && !(await ask())) return null;
  try {
    return await send(warn);
  } catch (cause) {
    if (
      !warn &&
      cause instanceof FailureError &&
      cause.failure.code === "WARRANTY_WARNING_CONFIRMATION_REQUIRED"
    ) {
      if (!(await ask())) return null;
      return send(true);
    }
    throw cause;
  }
}
export const WARRANTY_DECLINED =
  "No se guardó: rechazaste la advertencia de garantía. El valor anterior sigue vigente.";

const componentName = (row: MachineComponentConfig) =>
  row.component?.name ?? "Componente de un propietario anterior";

function ComponentHistory({ history }: { history: MachineComponentConfig[] }) {
  if (!history.length) return <p>Sin cambios registrados</p>;
  return (
    <div className="config-history">
      <h3>Historial de cambios ({history.length})</h3>
      <ol>
        {[...history].reverse().map((row) => (
          <li key={row.id}>
            {row.status === "active" ? "Activo" : "Inactivo"} · {ORIGIN_LABELS[row.origin]} · del{" "}
            {formatDate(row.validFrom)} al {formatDate(row.validTo)} · versión {row.version}
            {row.reason ? ` · Motivo: ${row.reason}` : " · Registrado antes de la cuenta actual"}
          </li>
        ))}
      </ol>
    </div>
  );
}

function ComponentDetail({
  row,
  history,
  installations,
  activity,
  onClose,
}: {
  row: MachineComponentConfig;
  history: MachineComponents["history"];
  installations: NonNullable<MachineComponents["installations"]>;
  activity: OwnActivity | undefined;
  onClose: () => void;
}) {
  return (
    <Dialog open title={componentName(row)} onClose={onClose} placement="side">
      <p>
        <strong>Garantía:</strong>{" "}
        {row.warrantyUntil ? `Hasta ${recordDate(row.warrantyUntil)}` : "Sin dato"}
      </p>
      <p className="catalog-description">
        {row.component ? row.component.description || "Sin descripción registrada." : "Sin dato"}
      </p>
      {activity && (
        <p>
          Actividad propia: {activity.name} · cada {formatFrequency(activity.defaultFrequency)} ·{" "}
          {activity.checklist.length} pasos
        </p>
      )}
      {installations.length > 0 && (
        <div className="config-history">
          <h3>Instalaciones en órdenes</h3>
          <ol>
            {installations.map((movement) => (
              <li key={movement.id}>
                {movement.action === "review"
                  ? "Instalado en la orden "
                  : `Instalación revertida por ${{ correct: "corrección", reopen: "reapertura", cancel: "cancelación" }[movement.action]} de la orden `}
                <a href={`/maintenance/work-orders/${movement.orderId}`}>{movement.folio}</a>
                {" · "}
                {movement.action === "review"
                  ? recordDate(movement.installedOn)
                  : formatDate(movement.createdAt)}
                {" · Lote "}
                {movement.lot || "Sin dato"}
              </li>
            ))}
          </ol>
        </div>
      )}
      <ComponentHistory
        history={history.filter((entry) => entry.componentCatalogId === row.componentCatalogId)}
      />
    </Dialog>
  );
}

/**
 * "Componentes" tab of the machine file (TASK-F4-22): active and inactive components with their
 * origin, add from the catalog, create an own component with its activity (RA-01-D3), activate
 * or deactivate, and the history. Writes follow RA-01-D2; the API re-checks them.
 */
export function MachineComponentsPanel({
  machineId,
  modelId,
  client,
  mode,
  canCreateOwn,
}: {
  machineId: string;
  modelId?: string | null | undefined;
  client: EquipmentClient;
  mode: ConfigurationMode;
  canCreateOwn: boolean;
}) {
  const [ownGuide, setOwnGuide] = useState<ExecutionGuide>();
  const [ownGuideDirty, setOwnGuideDirty] = useState(false);
  const [chosen, setChosen] = useState("");
  const [detailId, setDetailId] = useState<string>();
  const [added, setAdded] = useState(false);
  useUnsavedChanges(ownGuideDirty);
  const load = useCallback(
    async () =>
      Promise.all([
        client.get<MachineComponents>(`machines/${machineId}/components`),
        client.get<CatalogRow[]>("catalogs"),
        client.get<CatalogModel[]>("technical-models"),
      ]),
    [client, machineId],
  );
  const { data, failure, reload } = useResource(load);
  if (!data) return <SectionState failure={failure} onRetry={reload} />;
  const [components, catalog, models] = data;
  const editing = mode === "edit";
  const byId = new Map(catalog.map((row) => [row.id, row]));
  const configured = new Set(components.current.map((row) => row.componentCatalogId));
  // A transfer closes the former owner's private components. Keep their last version
  // available for consultation even when only the history contains them.
  const previous = new Map<string, MachineComponentConfig>();
  for (const row of components.history) {
    if (!row.component && !configured.has(row.componentCatalogId)) {
      previous.set(row.componentCatalogId, row);
    }
  }
  const rows = [...components.current, ...previous.values()];
  const detail = rows.find((row) => row.componentCatalogId === detailId);
  const available = catalog.filter((row) => {
    const compatible = row.data?.compatibleModelIds;
    return (
      row.kind === "component" &&
      (!row.status || row.status === "active") &&
      !configured.has(row.id) &&
      (!Array.isArray(compatible) ||
        !compatible.length ||
        (!!modelId && compatible.includes(modelId)))
    );
  });
  const transition =
    (row: MachineComponentConfig, action: "activate" | "deactivate") =>
    async (form: FormData, key: string): Promise<ActionResult> => {
      await client.send(
        `machines/${machineId}/components/${row.componentCatalogId}/${action}`,
        { reason: String(form.get("reason")), confirmation: true },
        { version: row.version, key },
      );
      reload();
      return action === "activate"
        ? "Componente activado. El calendario se recalcula en segundo plano."
        : "Componente desactivado. Sus actividades futuras se cancelan; el historial se conserva.";
    };
  return (
    <section aria-label="Configuración de componentes">
      <h2 id={`components-${machineId}`}>Componentes de la máquina</h2>
      <ModeNotice mode={mode} />
      {editing && (
        // Adding comes before the list, as two buttons, not as text at the end (UXD-28).
        <div className="machine-components-actions">
          {editing && (
            <ActionForm
              summary="Agregar componente del catálogo"
              trigger="md"
              submitLabel="Agregar componente"
              onReload={reload}
              onSubmit={async (form, key) => {
                await client.send(
                  `machines/${machineId}/components`,
                  {
                    componentCatalogId: String(form.get("componentCatalogId")),
                    reason: String(form.get("reason")),
                    confirmation: true,
                  },
                  { key },
                );
                reload();
                setAdded(true);
                return "Componente agregado. El calendario se recalcula en segundo plano.";
              }}
            >
              <label>
                Componente
                <select
                  name="componentCatalogId"
                  required
                  value={chosen}
                  onChange={(event) => setChosen(event.target.value)}
                >
                  <option value="" disabled>
                    Selecciona un componente
                  </option>
                  {available.map((row) => (
                    <option key={row.id} value={row.id}>
                      {catalogName(row)} · {row.scope === "ACCOUNT" ? "propio" : "catálogo ICE24"}
                    </option>
                  ))}
                </select>
              </label>
              {chosen && (
                <div>
                  <ComponentIconView iconKey={byId.get(chosen)?.data?.iconKey} />
                  <p className="catalog-description">
                    {String(byId.get(chosen)?.data?.description || "Sin descripción registrada.")}
                  </p>
                </div>
              )}
              {available.length === 0 && (
                <p className="config-hint">
                  No hay otros componentes compatibles disponibles para esta máquina.
                </p>
              )}
            </ActionForm>
          )}
          {editing && canCreateOwn && (
            <ActionForm
              summary="Crear componente propio"
              trigger="md"
              submitLabel="Crear y agregar a la máquina"
              onReload={reload}
              onSubmit={async (form, key) => {
                const frequency = readFrequency(form, "frequency");
                const parsed = createAccountCatalogEntrySchema.safeParse({
                  code: String(form.get("code")).trim().toUpperCase(),
                  kind: "component",
                  name: String(form.get("name")).trim(),
                  ...readCatalogMetadata(form),
                  ...(String(form.get("description")).trim()
                    ? { description: String(form.get("description")).trim() }
                    : {}),
                  maintenanceActivity: {
                    code: String(form.get("activityCode")).trim().toUpperCase(),
                    name: String(form.get("activityName")).trim(),
                    category: String(form.get("category")),
                    defaultFrequency: frequency,
                    checklist: String(form.get("checklist"))
                      .split("\n")
                      .map((line) => line.trim())
                      .filter(Boolean)
                      .map((label, index) => ({
                        code: `PASO_${index + 1}`,
                        label,
                        required: true,
                      })),
                    evidenceRules: {
                      required: form.has("evidenceRequired"),
                      minimumFiles: Number(form.get("minimumFiles") || 0),
                    },
                    ...(form.get("executionGuide")
                      ? { executionGuide: JSON.parse(String(form.get("executionGuide"))) }
                      : {}),
                  },
                });
                if (!parsed.success)
                  throw new RangeError(
                    "Revisa los datos: código en mayúsculas (2 a 40 caracteres), nombre, frecuencia, al menos un paso del checklist y, si la evidencia es obligatoria, mínimo un archivo.",
                  );
                const entry = await client.send<{ id: string }>(
                  "account-catalog-entries",
                  parsed.data,
                  {
                    key,
                  },
                );
                await client.send(
                  `machines/${machineId}/components`,
                  {
                    componentCatalogId: entry.id,
                    reason: String(form.get("reason")),
                    confirmation: true,
                  },
                  { key },
                );
                reload();
                setOwnGuide(undefined);
                setOwnGuideDirty(false);
                setAdded(true);
                return "Componente propio creado y agregado. Su actividad se programa en segundo plano.";
              }}
            >
              <div className="equipment-fields">
                <label>
                  Código del componente
                  <input name="code" required maxLength={40} pattern="[A-Za-z0-9_\-]{2,40}" />
                </label>
                <label>
                  Nombre
                  <input name="name" required maxLength={200} />
                </label>
                <CatalogMetadataFields models={models ?? []} />
                <label>
                  Código de la actividad
                  <input
                    name="activityCode"
                    required
                    maxLength={40}
                    pattern="[A-Za-z0-9_\-]{2,40}"
                  />
                </label>
                <label>
                  Nombre de la actividad
                  <input name="activityName" required maxLength={200} />
                </label>
                <label>
                  Tipo de actividad
                  <select name="category" defaultValue="maintenance">
                    <option value="maintenance">Mantenimiento</option>
                    <option value="sanitation">Sanitización</option>
                    <option value="inspection">Inspección</option>
                  </select>
                </label>
              </div>
              <FrequencyFields prefix="frequency" legend="Frecuencia de la actividad" />
              <label>
                Pasos del checklist (uno por línea)
                <textarea name="checklist" required maxLength={4000} />
              </label>
              <input
                type="hidden"
                name="executionGuide"
                value={ownGuide ? JSON.stringify(ownGuide) : ""}
              />
              <ExecutionGuideEditor
                value={ownGuide}
                disabled={!editing}
                onChange={(guide) => {
                  setOwnGuide(guide);
                  setOwnGuideDirty(true);
                }}
              />
              <div className="equipment-fields">
                <label className="config-check">
                  <input type="checkbox" name="evidenceRequired" defaultChecked />
                  La evidencia es obligatoria
                </label>
                <label>
                  Evidencias mínimas
                  <input name="minimumFiles" type="number" min={0} max={20} defaultValue={1} />
                </label>
              </div>
            </ActionForm>
          )}
        </div>
      )}
      <p>
        <ButtonLink
          variant={added ? "primary" : "secondary"}
          icon="calendar"
          href={`/machines/${machineId}?${SECTION_PARAM}=frequencies`}
        >
          Configurar frecuencia y alertas
        </ButtonLink>
      </p>
      {failure && <SectionState failure={failure} onRetry={reload} />}
      {rows.length === 0 ? (
        <ServiceState
          kind="empty"
          title="Sin componentes"
          message="Esta máquina aún no tiene componentes configurados."
        />
      ) : (
        <Table
          className="machine-components-catalog"
          caption="Componentes de la máquina"
          captionHidden
          rows={rows}
          getRowId={(row) => row.id}
          columns={[
            {
              id: "icon",
              header: "Ícono",
              cell: (row) => {
                if (!row.component) return "Sin dato";
                const family = COMPONENT_ICONS[row.component.iconKey ?? "generic"];
                return (
                  <span className="component-family">
                    <span
                      className={`component-family-icon component-family-icon--${row.component.iconKey ?? "generic"}`}
                    >
                      <Icon name={family.icon} />
                    </span>
                    {family.label}
                  </span>
                );
              },
            },
            {
              id: "name",
              header: "Nombre",
              mobile: "title",
              cell: (row) => <strong>{componentName(row)}</strong>,
            },
            { id: "model", header: "Modelo", cell: (row) => row.model || "Sin dato" },
            {
              id: "source",
              header: "Procedencia",
              cell: (row) =>
                row.component ? (
                  <>
                    {row.component.scope === "OFFICIAL" ? "ICE24" : "Propio"}
                    {row.origin !== "ACCOUNT_CUSTOM" && (
                      <span className="component-origin">{ORIGIN_LABELS[row.origin]}</span>
                    )}
                  </>
                ) : (
                  "Sin dato"
                ),
            },
            {
              id: "installation",
              header: "Instalación",
              cell: (row) => (row.installedOn ? recordDate(row.installedOn) : "Sin dato"),
            },
            {
              id: "status",
              header: "Estado",
              cell: (row) =>
                row.validTo ? (
                  <StatusTag tone="nodata">Hasta {recordDate(row.validTo)}</StatusTag>
                ) : (
                  <StatusTag tone={row.status === "active" ? "success" : "nodata"}>
                    {row.status === "active" ? "Activo" : "Inactivo"}
                  </StatusTag>
                ),
            },
          ]}
          rowActions={(row) => {
            const action = row.status === "active" ? "Desactivar" : "Activar";
            return (
              <div className="component-row-actions">
                <Button
                  variant="tertiary"
                  size="sm"
                  aria-label={`Ver detalle de ${componentName(row)}`}
                  aria-haspopup="dialog"
                  onClick={() => setDetailId(row.componentCatalogId)}
                >
                  Ver detalle
                </Button>
                {editing && row.component && (
                  <>
                    <ComponentDetailsEditor
                      row={row}
                      machineId={machineId}
                      client={client}
                      reload={reload}
                    />
                    <ActionForm
                      summary={`${action} ${row.component.name}`}
                      triggerLabel={action}
                      submitLabel={action}
                      trigger="sm"
                      onSubmit={transition(
                        row,
                        row.status === "active" ? "deactivate" : "activate",
                      )}
                      onReload={reload}
                    />
                  </>
                )}
              </div>
            );
          }}
        />
      )}
      {detail && (
        <ComponentDetail
          row={detail}
          history={components.history}
          installations={(components.installations ?? []).filter(
            (entry) => entry.componentCatalogId === detail.componentCatalogId,
          )}
          activity={detail.component ? activityOf(byId.get(detail.componentCatalogId)) : undefined}
          onClose={() => setDetailId(undefined)}
        />
      )}
    </section>
  );
}

function ComponentDetailsEditor({
  row,
  machineId,
  client,
  reload,
}: {
  row: MachineComponentConfig;
  machineId: string;
  client: EquipmentClient;
  reload: () => void;
}) {
  return (
    <ActionForm
      summary={`Editar ${row.component?.name ?? "componente"}`}
      triggerLabel="Editar"
      trigger="sm"
      submitLabel="Guardar componente"
      onReload={reload}
      onSubmit={async (form, key) => {
        const value = (name: string) => String(form.get(name) ?? "").trim() || null;
        const input = updateMachineComponentSchema.safeParse({
          model: value("model"),
          installedOn: value("installedOn"),
          warrantyUntil: value("warrantyUntil"),
          reason: value("reason"),
          confirmation: true,
        });
        if (!input.success)
          throw new RangeError(
            "Revisa las fechas: la garantía no puede terminar antes de la instalación.",
          );
        await client.send(
          `machines/${machineId}/components/${row.componentCatalogId}`,
          input.data,
          { method: "PATCH", version: row.version, key },
        );
        reload();
        return "Datos del componente guardados.";
      }}
    >
      <label>
        Modelo
        <input name="model" defaultValue={row.model ?? ""} maxLength={200} />
      </label>
      <label>
        Fecha de instalación
        <input name="installedOn" type="date" defaultValue={row.installedOn ?? ""} />
      </label>
      <label>
        Garantía hasta
        <input name="warrantyUntil" type="date" defaultValue={row.warrantyUntil ?? ""} />
      </label>
    </ActionForm>
  );
}

function FrequencyCard({
  item,
  machineId,
  client,
  editing,
  ask,
  reload,
}: {
  item: EffectiveFrequency;
  machineId: string;
  client: EquipmentClient;
  editing: boolean;
  ask: ReturnType<typeof useWarrantyQuestion>["ask"];
  reload: () => void;
}) {
  const own = item.machineOverride;
  const target = {
    activityCode: item.activityCode,
    componentCatalogId: item.componentCatalogId,
  };
  return (
    <div className="machine-frequency-actions">
      {editing && (
        <ActionForm
          summary={`Cambiar frecuencia de ${item.activityName}`}
          submitLabel="Guardar frecuencia"
          onReload={reload}
          onSubmit={async (form, key) => {
            const frequency = readFrequency(form, "frequency")!;
            const alertLead = readFrequency(form, "alert");
            const body = (acknowledged: boolean) => ({
              ...target,
              frequency,
              alertLead,
              ...(acknowledged ? { warrantyWarningAcknowledged: true } : {}),
              reason: String(form.get("reason")),
              confirmation: true,
            });
            const saved = await sendWithWarranty(
              (acknowledged) =>
                client.send(`machines/${machineId}/frequency-overrides`, body(acknowledged), {
                  method: own ? "PUT" : "POST",
                  version: own?.version,
                  key: acknowledged ? `${key}-ack` : key,
                }),
              needsWarrantyWarning(item.warrantyApplies, [item.factory.frequency], frequency),
              () => ask(item.activityName, [item.factory.frequency], frequency, "esta máquina"),
            );
            if (saved === null) return WARRANTY_DECLINED;
            reload();
            return "Frecuencia guardada. El calendario se recalcula en segundo plano; revísalo en «Calendario».";
          }}
        >
          <FrequencyFields prefix="frequency" legend="Nueva frecuencia" value={item.frequency} />
          <FrequencyFields
            prefix="alert"
            legend="Aviso anticipado (opcional)"
            value={item.alertLead}
            required={false}
            hint="Déjalo vacío para no avisar antes del vencimiento."
          />
        </ActionForm>
      )}
      {editing && (
        <ActionForm
          emptyHint={own ? undefined : NOTHING_TO_RESET}
          summary={`Restablecer valor de fábrica de ${item.activityName}`}
          submitLabel="Restablecer valor de fábrica"
          onReload={reload}
          onSubmit={async (form, key) => {
            await client.send(
              `machines/${machineId}/frequency-overrides/reset`,
              {
                activityCode: item.activityCode,
                ...(item.componentCatalogId ? { componentCatalogId: item.componentCatalogId } : {}),
                reason: String(form.get("reason")),
                confirmation: true,
              },
              { key },
            );
            reload();
            return "Valor de fábrica restablecido. El calendario se recalcula en segundo plano.";
          }}
        />
      )}
    </div>
  );
}

/**
 * "Frecuencias y alertas" section (TASK-F4-22): per activity the ICE24 factory value, the
 * client value and its source (machine → account → template). Leaving the factory value asks
 * for the warranty warning (RA-01-D1); "Restablecer valores de fábrica" per activity, per
 * component and for the whole machine.
 */
export function MachineFrequenciesPanel({
  machineId,
  client,
  mode,
  timezone,
}: {
  machineId: string;
  client: EquipmentClient;
  mode: ConfigurationMode;
  timezone: string | null;
}) {
  const load = useCallback(
    async () =>
      Promise.all([
        client.get<MachineFrequencies>(`machines/${machineId}/frequencies`),
        client.get<MachineComponents>(`machines/${machineId}/components`),
        client.get<MachineSchedule[]>(`machines/${machineId}/schedules`),
        // One clock for every row, read with the data.
        Date.now(),
      ]),
    [client, machineId],
  );
  const { data, failure, reload } = useResource(load);
  const { ask, dialog } = useWarrantyQuestion();
  if (!data) return <SectionState failure={failure} onRetry={reload} />;
  const [frequencies, components, schedules, now] = data;
  const next = (item: EffectiveFrequency) =>
    nextSchedule(schedules, item.activityCode, item.componentCatalogId);
  const editing = mode === "edit";
  const names = new Map(
    components.current.map((row) => [row.componentCatalogId, row.component?.name ?? null]),
  );
  const groups = new Map<string | null, EffectiveFrequency[]>();
  for (const item of frequencies.items)
    groups.set(item.componentCatalogId, [...(groups.get(item.componentCatalogId) ?? []), item]);
  const reset =
    (body: Record<string, unknown>, message: string) =>
    async (form: FormData, key: string): Promise<ActionResult> => {
      await client.send(
        `machines/${machineId}/frequency-overrides/reset`,
        { ...body, reason: String(form.get("reason")), confirmation: true },
        { key },
      );
      reload();
      return message;
    };
  return (
    <section aria-labelledby={`frequencies-${machineId}`}>
      <h2 id={`frequencies-${machineId}`}>Frecuencias y alertas</h2>
      <ModeNotice mode={mode} />
      <p className="config-hint">
        Orden de prioridad: valor de esta máquina → valor de la cuenta → valor de fábrica ICE24.
        Cambiar una frecuencia solo recalcula actividades futuras; el historial no cambia.
      </p>
      {failure && <SectionState failure={failure} onRetry={reload} />}
      {frequencies.items.length === 0 ? (
        <ServiceState
          kind="empty"
          title="Sin frecuencias configurables"
          message="Esta máquina no tiene actividades programadas por tiempo."
        />
      ) : (
        [...groups.entries()].map(([componentId, items]) => {
          const name = componentId ? (names.get(componentId) ?? "Componente propio") : null;
          return (
            <section key={componentId ?? "template"} className="config-group">
              <h3>{name ? `Componente propio: ${name}` : "Actividades de la plantilla ICE24"}</h3>
              <Table
                caption={name ? `Frecuencias de ${name}` : "Frecuencias de la máquina"}
                captionHidden
                rows={items}
                getRowId={(item) => `${item.componentCatalogId ?? "template"}-${item.activityCode}`}
                columns={[
                  {
                    id: "activity",
                    header: "Actividad",
                    mobile: "title",
                    cell: (item) => (
                      <>
                        <strong>{item.activityName}</strong>
                        <p>{ACTIVITY_TYPE_LABELS[item.activityType]}</p>
                      </>
                    ),
                  },
                  {
                    id: "state",
                    header: "Estado",
                    cell: (item) => {
                      const state = scheduleState(next(item), now);
                      return <StatusTag tone={state.tone}>{state.label}</StatusTag>;
                    },
                  },
                  {
                    id: "component",
                    header: "Componente",
                    cell: () => name ?? "Plantilla ICE24",
                  },
                  {
                    id: "frequency",
                    header: "Frecuencia vigente",
                    cell: (item) => (
                      <>
                        Cada {formatFrequency(item.frequency)}
                        {item.differsFromFactory && (
                          <p>
                            {item.warrantyApplies ? "De fábrica" : "Por defecto"}: cada{" "}
                            {formatFrequency(item.factory.frequency)}
                          </p>
                        )}
                        {item.warrantyApplies && item.differsFromFactory && (
                          <p className="config-warning">
                            Distinto del valor de fábrica: puede afectar la garantía.
                            {item.machineOverride?.warrantyWarningAcknowledgedAt &&
                              ` Advertencia aceptada el ${formatDate(item.machineOverride.warrantyWarningAcknowledgedAt)}.`}
                          </p>
                        )}
                      </>
                    ),
                  },
                  {
                    id: "source",
                    header: "Procedencia",
                    cell: (item) => sourceLabel(item.source, !!item.componentCatalogId),
                  },
                  {
                    id: "next",
                    header: "Próximo vencimiento",
                    cell: (item) => {
                      const due = next(item)?.due_at;
                      return due ? (
                        <a
                          href={`/maintenance?${new URLSearchParams({ view: "list", machineId, activity: item.activityName })}`}
                        >
                          {formatOperationalDate(due, timezone, { dateOnly: true })}
                          <span className="ids-visually-hidden">
                            : ver vencimientos de {item.activityName}
                          </span>
                        </a>
                      ) : (
                        "Sin programar"
                      );
                    },
                  },
                  {
                    id: "alerts",
                    header: "Aviso anticipado",
                    cell: (item) => formatFrequency(item.alertLead, "Sin aviso anticipado"),
                  },
                ]}
                /* N3: one card per activity; six columns split words, and editing needs the full
                   width for its forms and warranty warning. */
                view="bloques"
                className="machine-frequencies"
                getRowLabel={(item) => item.activityName}
                rowActions={
                  editing
                    ? (item) => (
                        <FrequencyCard
                          item={item}
                          machineId={machineId}
                          client={client}
                          editing={editing}
                          ask={ask}
                          reload={reload}
                        />
                      )
                    : undefined
                }
              />
              {editing && componentId && (
                <ActionForm
                  emptyHint={
                    items.some((item) => item.machineOverride) ? undefined : NOTHING_TO_RESET
                  }
                  summary={`Restablecer valores de fábrica del componente ${name}`}
                  submitLabel="Restablecer componente"
                  onReload={reload}
                  onSubmit={reset(
                    { componentCatalogId: componentId },
                    "Valores del componente restablecidos. El calendario se recalcula en segundo plano.",
                  )}
                />
              )}
            </section>
          );
        })
      )}
      {editing && frequencies.items.length > 0 && (
        <ActionForm
          emptyHint={
            frequencies.items.some((item) => item.machineOverride) ? undefined : NOTHING_TO_RESET
          }
          summary="Restablecer valores de fábrica de toda la máquina"
          submitLabel="Restablecer máquina"
          onReload={reload}
          onSubmit={reset(
            {},
            "Valores de la máquina restablecidos. Rigen los de la cuenta o los de fábrica.",
          )}
        />
      )}
      {frequencies.items.some((item) => item.source === "ACCOUNT") && (
        <p className="config-hint">
          Los valores definidos para toda la cuenta se restablecen en «Componentes y frecuencias» de
          la cuenta.
        </p>
      )}
      {dialog}
    </section>
  );
}
