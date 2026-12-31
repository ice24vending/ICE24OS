"use client";
import { LiveRegion, PageHeader, PageWidth } from "@ice24/ui";

import { useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import {
  activityInputSchema,
  executionGuideSchema,
  accountMemberSchema,
  moduleConfigurationSchema,
  type AccountMember,
  type MachineOverview,
  type EquipmentConfigurationAccess,
  type ModuleConfiguration,
} from "@ice24/contracts";
import { Button, Dialog, type IconName } from "@ice24/ui";
import { SectionTabs } from "../navigation/section-tabs";
import { useAccountAccess } from "../account-shell/access-provider";
import { ServiceState } from "../../components/system-state/service-state";
import { toFailure, type Failure } from "../../components/system-state/failure";
import { CatalogPanel } from "./catalog-panel";
import { AccountConfiguration } from "./account-configuration";
import { UsersTable } from "../users/users-table";
import { AccountSummary, type AccountRow } from "./account-summary";
import { TransfersTable, type TransferRow } from "./transfers-table";
import { loadMachines, type MachineFocus } from "../machines/model";
import { MachineList } from "../machines/list-screen";
import { FilePicker } from "../files/file-picker";
import { createEquipmentClient } from "./configuration-client";
import { accountConfigurationMode } from "./configuration-model";
import { ExecutionGuideEditor } from "./execution-guide-editor";
import { useUnsavedChanges } from "../context/unsaved-changes";

export type Row = {
  id: string;
  row_version: number;
  status?: string;
  name?: string;
  code?: string;
  folio?: string;
  machine_code?: string;
  model_id?: string;
  template_id?: string;
  branch_id?: string;
  account_id?: string;
  data?: Record<string, unknown>;
  definition?: Record<string, unknown>;
  details?: Record<string, unknown>;
  [key: string]: unknown;
};
export type Access = {
  demo?: { isDemo: boolean; demoExpiresAt: string | null };
  accountId: string;
  canAdmin: boolean;
  canManage: boolean;
  hasMfa: boolean;
  accessMode: string;
  accountWide: boolean;
  /** RA-01-D2 controls for components and frequencies (TASK-F4-22). */
  configuration?: EquipmentConfigurationAccess;
};
export type Field = {
  key: string;
  label: string;
  type?: "text" | "number" | "checkbox" | "textarea" | "email";
  options?: { value: string; label: string }[];
  value?: string | number | boolean | string[] | undefined;
  multiple?: boolean;
  required?: boolean;
};
export type Mutation = (
  path: string,
  body: unknown,
  version?: number,
  method?: string,
  key?: string,
) => Promise<unknown>;
const label = (row: Row) =>
  String(
    row.name ??
      row.display_name ??
      row.data?.name ??
      row.machine_code ??
      row.folio ??
      row.code ??
      row.id,
  );
const options = (rows: Row[]) => rows.map((r) => ({ value: r.id, label: label(r) }));
const reasonField: Field = {
  key: "reason",
  label: "Motivo (al menos 10 caracteres)",
  type: "textarea",
  required: true,
};
const confirmation: Field = {
  key: "confirmation",
  label: "Confirmo que revisé los datos y deseo ejecutar esta acción",
  type: "checkbox",
  required: true,
};
export function Editor({
  title,
  fields,
  submit,
  disabled = false,
  button = "Guardar",
  defaultOpen = false,
}: {
  title: string;
  fields: Field[];
  submit: (values: Record<string, unknown>, key: string) => Promise<unknown>;
  disabled?: boolean;
  button?: string;
  defaultOpen?: boolean;
}) {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const last = useRef({ body: "", key: "" });
  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled || pending) return;
    const form = new FormData(event.currentTarget);
    const values: Record<string, unknown> = {};
    for (const f of fields)
      values[f.key] = f.multiple
        ? form.getAll(f.key)
        : f.type === "checkbox"
          ? form.has(f.key)
          : f.type === "number"
            ? form.get(f.key) === ""
              ? null
              : Number(form.get(f.key))
            : String(form.get(f.key) ?? "");
    const serialized = JSON.stringify(values);
    if (last.current.body !== serialized)
      last.current = { body: serialized, key: crypto.randomUUID() };
    setPending(true);
    setMessage("");
    try {
      await submit(values, last.current.key);
      setMessage("Guardado correctamente.");
      last.current = { body: "", key: "" };
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.name === "ZodError"
            ? "Revisa los campos obligatorios y sus límites."
            : error.message
          : "No fue posible guardar.",
      );
    } finally {
      setPending(false);
    }
  }
  return (
    <details className="equipment-editor" open={defaultOpen || undefined}>
      <summary>{title}</summary>
      <form onSubmit={send}>
        <fieldset disabled={disabled || pending}>
          <legend>{title}</legend>
          <div className="equipment-fields">
            {fields.map((f) => (
              <label key={f.key}>
                {f.label}
                {f.options ? (
                  <select
                    name={f.key}
                    required={f.required}
                    multiple={f.multiple}
                    defaultValue={
                      f.multiple ? (Array.isArray(f.value) ? f.value : []) : String(f.value ?? "")
                    }
                  >
                    <option value="">Selecciona una opción</option>
                    {f.options.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                ) : f.type === "textarea" ? (
                  <textarea
                    name={f.key}
                    required={f.required}
                    defaultValue={String(f.value ?? "")}
                    maxLength={2000}
                  />
                ) : f.type === "checkbox" ? (
                  <input
                    name={f.key}
                    type="checkbox"
                    required={f.required}
                    defaultChecked={Boolean(f.value)}
                  />
                ) : (
                  <input
                    name={f.key}
                    type={f.type ?? "text"}
                    step={f.type === "number" ? "any" : undefined}
                    required={f.required}
                    defaultValue={String(f.value ?? "")}
                    maxLength={1000}
                  />
                )}
              </label>
            ))}
          </div>
          <Button icon="save" variant="primary" type="submit">
            {pending ? "Guardando…" : button}
          </Button>
        </fieldset>
        <LiveRegion>{message}</LiveRegion>
      </form>
    </details>
  );
}
const fold = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
/** Rows whose name, code, folio or serial number contain the text, ignoring case and accents. */
export const filterRows = (rows: Row[], text: string) => {
  const query = fold(text.trim());
  if (!query) return rows;
  return rows.filter((row) =>
    fold(
      [label(row), row.machine_code, row.code, row.folio, row.data?.serialNumber]
        .filter((value) => value != null)
        .join(" "),
    ).includes(query),
  );
};
function Listing({
  rows,
  select,
  empty = "No hay registros en este contexto.",
}: {
  rows: Row[];
  select?: (row: Row) => void;
  empty?: string;
}) {
  if (!rows.length) return <p>{empty}</p>;
  return (
    <ul className="equipment-list">
      {rows.map((row) => (
        <li key={row.id}>
          <span>
            <strong>{label(row)}</strong>
            {row.status && <small>{stateLabel(row.status)}</small>}
          </span>
          {select && (
            <Button icon="edit" variant="secondary" type="button" onClick={() => select(row)}>
              Ver / editar
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}
function stateLabel(state: unknown): string {
  const labels: Record<string, string> = {
    ACTIVE: "Activo",
    READ_ONLY: "Solo lectura",
    SUSPENDED: "Suspendido",
    active: "Activo",
    draft: "Borrador",
    submitted: "Enviado",
    in_review: "En revisión",
    information_required: "Información requerida",
    rejected: "Rechazado",
    published: "Publicado",
    superseded: "Sustituido",
    pending: "Pendiente",
    approved: "Aprobado",
    executed: "Ejecutado",
    cancelled: "Cancelado",
    archived: "Archivado",
    available: "Disponible",
    off: "Apagado",
    maintenance: "En mantenimiento",
    out_of_service: "Fuera de servicio",
    suspended: "Suspendido",
    retired: "Retirado",
    preventive_attention: "Atención preventiva",
    attention_required: "Requiere atención",
    optimal: "Óptimo",
    critical: "Crítico",
    private: "Privado",
    up_to_date: "Al día",
    expiring_soon: "Próximo a vencer",
    restricted: "Restringido",
    corrective_action: "Acción correctiva",
    withdrawn: "Retirado de publicación",
    completed: "Completado",
    in_progress: "En curso",
  };
  return labels[String(state)] ?? String(state ?? "");
}

/** Sidebar destinations served by this screen and the tabs each one shows (F6-D03). */
export const WORKSPACE_SECTIONS = {
  machines: "Máquinas",
  account: "Configuración de cuenta",
  ice24: "Administración ICE24",
} as const;
export type WorkspaceSection = keyof typeof WORKSPACE_SECTIONS;
const TAB_ICONS: Record<string, IconName> = {
  account: "building",
  users: "users",
  transfers: "transfer",
  machines: "machine",
  configuration: "component",
  templates: "document",
  admin: "shield",
  "admin/accounts": "user",
  dashboard: "home",
};
// The title names the active tab; the description says what it is for (UXD-15).
const TAB_DESCRIPTIONS: Record<string, string> = {
  requests: "Valida documentos y envía a revisión las solicitudes de alta de equipo.",
  account: "Consulta los datos de la cuenta y los módulos contratados.",
  users: "Invita personas y consulta su rol, alcance y último acceso.",
  transfers: "Consulta y cancela las transferencias de máquinas enviadas.",
  configuration: "Define los componentes y las frecuencias de mantenimiento de cada modelo.",
};
const SECTION_TABS: Record<WorkspaceSection, readonly string[]> = {
  machines: ["machines", "requests"],
  account: ["account", "users", "transfers", "configuration"],
  ice24: ["templates", "admin", "admin/accounts", "dashboard"],
};
const TAB_QUERY: Readonly<Record<string, string>> = {
  requests: "solicitudes",
  users: "usuarios",
  transfers: "transferencias",
  configuration: "configuracion",
};

export function EquipmentWorkspace({
  csrfToken,
  contextId,
  section,
  plan = null,
  focus,
  initialTab,
}: {
  csrfToken: string;
  contextId: string;
  focus?: MachineFocus | null | undefined;
  section: WorkspaceSection;
  /** Tab to open first, when the section offers it (`/account?pestana=usuarios`, UXD-09). */
  initialTab?: string | undefined;
  /** «Mi cuenta»: plan name and price, null without permission to read the subscription. */
  plan?: string | null;
}) {
  const [access, setAccess] = useState<Access>();
  const { syncMode, markReadOnly } = useAccountAccess();
  // «Solicitar alta de máquina» opens the requests tab with the new request already open.
  const [requesting, setRequesting] = useState(initialTab === "requests");
  const requestedTab =
    section === "machines" && initialTab === "solicitudes" ? "requests" : initialTab;
  const [tab, setTab] = useState(
    requestedTab && SECTION_TABS[section].includes(requestedTab)
      ? requestedTab
      : SECTION_TABS[section][0]!,
  );
  const [loading, setLoading] = useState(true);
  function selectTab(next: string, newRequest = false) {
    setTab(next);
    setRequesting(newRequest);
    if (section === "ice24") return;
    // Reflect local tabs in the shell without remounting the workspace or dropping list filters.
    const url = new URL(window.location.href);
    const value = newRequest ? "requests" : TAB_QUERY[next];
    if (value) url.searchParams.set("pestana", value);
    else url.searchParams.delete("pestana");
    if (section === "account" && next !== tab) window.history.pushState(null, "", url);
    else window.history.replaceState(null, "", url);
  }
  useEffect(() => {
    if (section !== "account") return;
    const restore = () => {
      const value = new URL(window.location.href).searchParams.get("pestana");
      const restored = SECTION_TABS.account.find((key) => TAB_QUERY[key] === value) ?? "account";
      if (restored !== tab) {
        setLoading(true);
        setTab(restored);
      }
    };
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, [section, tab]);
  const [rows, setRows] = useState<Row[]>([]);
  const [machineOverview, setMachineOverview] = useState<MachineOverview[]>([]);
  const [branches, setBranches] = useState<Row[]>([]);
  const [catalog, setCatalog] = useState<Row[]>([]);
  const [models, setModels] = useState<Row[]>([]);
  const [modules, setModules] = useState<ModuleConfiguration | null>(null);
  const [machineNames, setMachineNames] = useState<ReadonlyMap<string, string>>(new Map());
  const [selected, setSelected] = useState<Row>();
  const [error, setError] = useState<Failure>();
  const [updatedAt, setUpdatedAt] = useState<Date>();
  const client = useMemo(() => createEquipmentClient(contextId, csrfToken), [contextId, csrfToken]);
  const get = useCallback((path: string) => client.get<unknown>(path), [client]);
  const fetchWorkspace = useCallback(async () => {
    const permission = (await get("equipment-workspace")) as Access;
    if (section === "machines" && tab === "machines") {
      return {
        permission,
        branchRows: [] as Row[],
        catalogRows: [] as Row[],
        modelRows: [] as Row[],
        data: [] as Row[],
        overview: await loadMachines(get, {
          branchId: focus?.branchId,
          machineId: focus?.machineId,
        }),
        modules: null,
        machineNames: new Map<string, string>(),
      };
    }
    const [branchRows, catalogRows, modelRows] = await Promise.all([
      get("branches"),
      get("catalogs"),
      get("technical-models"),
    ]);
    const path =
      tab === "dashboard"
        ? "admin/dashboard"
        : tab === "account"
          ? `accounts/${permission.accountId}`
          : tab === "users"
            ? "account-users"
            : tab === "requests"
              ? "equipment-requests"
              : tab === "admin"
                ? "admin/equipment-requests"
                : tab === "templates"
                  ? "technical-models"
                  : tab === "transfers"
                    ? permission.canAdmin
                      ? "admin/machine-transfers"
                      : "machine-transfers"
                    : tab === "configuration"
                      ? null
                      : tab;
    // The account configuration screen loads its own sections (TASK-F4-22).
    const [data, modules, machines] = await Promise.all([
      path ? get(path) : [],
      // UXD-08: a failed module read leaves the account data visible with a notice.
      tab === "account"
        ? get("account-modules")
            .then((value) => moduleConfigurationSchema.parse(value))
            .catch(() => null)
        : null,
      tab === "transfers" || tab === "users" ? (get("machines") as Promise<Row[]>) : ([] as Row[]),
    ]);
    return {
      permission,
      branchRows: branchRows as Row[],
      catalogRows: catalogRows as Row[],
      modelRows: modelRows as Row[],
      // UXD-09: a list that breaks the contract shows the error state, not an empty table.
      data:
        tab === "users"
          ? (accountMemberSchema.array().parse(data) as unknown as Row[])
          : Array.isArray(data)
            ? (data as Row[])
            : [data as Row],
      overview: [] as MachineOverview[],
      modules,
      machineNames: new Map(
        machines.map((m) => [
          m.id,
          [m.data?.internalName ?? label(m), m.machine_code].filter(Boolean).join(" · "),
        ]),
      ),
    };
  }, [get, tab, section, focus?.branchId, focus?.machineId]);
  const applyWorkspace = useCallback(
    (result: Awaited<ReturnType<typeof fetchWorkspace>>) => {
      setAccess(result.permission);
      syncMode(result.permission.accessMode);
      setBranches(result.branchRows);
      setCatalog(result.catalogRows);
      setModels(result.modelRows);
      setRows(result.data);
      setMachineOverview(result.overview ?? []);
      setModules(result.modules);
      setMachineNames(result.machineNames);
      setError(undefined);
      setSelected(undefined);
      setUpdatedAt(new Date());
      setLoading(false);
    },
    [syncMode],
  );
  const load = useCallback(async () => {
    try {
      applyWorkspace(await fetchWorkspace());
    } catch (e) {
      setRows([]);
      setError(toFailure(e, "No fue posible cargar los datos."));
      setLoading(false);
    }
  }, [fetchWorkspace, applyWorkspace]);
  useEffect(() => {
    let active = true;
    void fetchWorkspace().then(
      (result) => {
        if (active) applyWorkspace(result);
      },
      (e) => {
        if (active) {
          setRows([]);
          setError(toFailure(e, "No fue posible cargar los datos."));
          setLoading(false);
        }
      },
    );
    return () => {
      active = false;
    };
  }, [fetchWorkspace, applyWorkspace]);
  const mutate: Mutation = async (
    path,
    body,
    version,
    method = "POST",
    key = crypto.randomUUID(),
  ) => {
    if (access?.accessMode !== "ACTIVE" || !access.canManage)
      throw new Error(
        "La cuenta no permite modificaciones. Actualiza los datos o revisa Suscripción.",
      );
    const form = new FormData();
    form.set("csrfToken", csrfToken);
    form.set("path", path);
    form.set("method", method);
    form.set("body", JSON.stringify(body));
    form.set("key", key);
    if (version) form.set("version", String(version));
    const response = await fetch("/api/equipment", {
      method: "POST",
      body: form,
      headers: { "x-ice24-workspace-context": contextId },
    });
    const result: unknown = await response.json();
    if (!response.ok) {
      if ((result as { code?: string }).code === "ACCOUNT_READ_ONLY") {
        setAccess((current) =>
          current ? { ...current, accessMode: "READ_ONLY", canManage: false } : current,
        );
        markReadOnly(); // the shell banner explains the cause (F5-15)
      }
      throw new Error((result as { message: string }).message);
    }
    if (!path.startsWith("equipment-files")) {
      setLoading(true);
      await load();
    }
    return result;
  };
  const disabled = loading || access?.accessMode !== "ACTIVE" || !access?.canManage;
  const adminDisabled = disabled || !access?.canAdmin || !access?.hasMfa;
  const accountConfiguration = accountConfigurationMode(access?.configuration, access?.accessMode);
  const allTabs = [
    { id: "machines", name: "Máquinas" },
    { id: "requests", name: "Solicitudes" },
    ...(access?.accountWide
      ? [
          { id: "account", name: "Mi cuenta" },
          { id: "users", name: "Usuarios" },
          { id: "transfers", name: "Transferencias" },
        ]
      : []),
    // RA-01-D2: the Operator (branch administrator) never sees the account configuration.
    ...(accountConfiguration !== "hidden"
      ? [{ id: "configuration", name: "Componentes y frecuencias" }]
      : []),
    ...(access?.canAdmin
      ? [
          { id: "templates", name: "Catálogos y plantillas" },
          { id: "admin", name: "Validaciones" },
          { id: "admin/accounts", name: "Cuentas ICE24" },
          { id: "dashboard", name: "Panel ICE24" },
        ]
      : []),
  ];
  const nav = allTabs.filter((n) => SECTION_TABS[section].includes(n.id));
  const tabName = nav.find((n) => n.id === tab)?.name;
  // One set of section tabs for every tab of the section (UXD-15): same component, same place.
  const sectionNav = nav.length > 1 && (
    <SectionTabs
      destinations={nav.map((item) => item.id)}
      label="Secciones"
      items={nav.map((item) => ({
        id: item.id,
        label: item.name,
        icon: TAB_ICONS[item.id] ?? "list",
        current: tab === item.id,
        onSelect: () => {
          setLoading(true);
          selectTab(item.id);
          if (tab === item.id) void load();
        },
      }))}
    />
  );
  // UXD-04 owns machine details at /machines/[id]; this workspace keeps list and requests.
  if (section === "machines" && tab === "machines")
    return (
      <MachineList
        rows={machineOverview}
        loading={loading}
        failure={error}
        updatedAt={
          updatedAt?.toLocaleTimeString("es-MX", {
            hour: "2-digit",
            minute: "2-digit",
            timeZone: "America/Mexico_City",
          }) ?? ""
        }
        refresh={() => {
          setLoading(true);
          void load();
        }}
        navigation={sectionNav}
        onRequest={
          access?.accessMode === "ACTIVE" && access.canManage
            ? () => {
                setLoading(true);
                selectTab("requests", true);
              }
            : undefined
        }
      />
    );
  return (
    <PageWidth
      as="main"
      id="main-content"
      className="ids-layout equipment-shell"
      data-page-ready={section === "ice24" ? undefined : String(!loading)}
    >
      <PageHeader
        title={tabName ?? WORKSPACE_SECTIONS[section]}
        description={TAB_DESCRIPTIONS[tab]}
        navigation={sectionNav}
        actions={
          <div className="equipment-refresh">
            <Button
              variant="secondary"
              icon="refresh"
              loading={loading}
              aria-busy={loading}
              onClick={() => {
                setLoading(true);
                void load();
              }}
            >
              Actualizar datos
            </Button>
            {updatedAt && (
              <small>
                Actualizado a las{" "}
                {updatedAt.toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" })}
              </small>
            )}
          </div>
        }
      />
      {access?.demo?.isDemo && (
        <div className="notice" role="status">
          <strong>Datos ficticios · Cuenta demo</strong>
          <p>
            Al contratar se creará una cuenta productiva limpia. Consulta la vigencia en{" "}
            <a href="/subscription">Suscripción</a>.
          </p>
        </div>
      )}
      {access?.accessMode === "READ_ONLY" && (
        <p className="write-blocked">
          Las acciones de creación y modificación están deshabilitadas mientras la cuenta esté en
          modo lectura.
        </p>
      )}
      {access && !access.hasMfa && access.canManage && (
        <p className="notice">
          Para publicar, aprobar, trasladar, retirar o transferir,{" "}
          <a href="/access/mfa">verifica tu segundo factor</a>.
        </p>
      )}
      {loading ? (
        <ServiceState kind="loading" title="Cargando datos del contexto…" skeleton="list" />
      ) : error ? (
        <ServiceState
          kind={error.kind}
          message={error.message}
          correlationId={error.correlationId}
          onRetry={() => void load()}
        />
      ) : (
        // «Mi cuenta» already reads in cards: a frame around them only took room.
        <section className={tab === "account" ? undefined : "content-card"}>
          {tab === "dashboard" ? (
            <Dashboard get={get} />
          ) : tab === "account" ? (
            rows[0] && (
              <AccountSummary
                row={rows[0] as AccountRow}
                modules={modules}
                plan={plan}
                client={client}
                canEdit={!disabled}
                onSaved={() => {
                  setLoading(true);
                  void load();
                }}
              />
            )
          ) : tab === "configuration" ? (
            accountConfiguration !== "hidden" && (
              <AccountConfiguration
                client={client}
                mode={accountConfiguration}
                hasMfa={Boolean(access?.hasMfa)}
                models={models}
                officialComponents={catalog.filter(
                  (c) => c.scope === "OFFICIAL" && c.kind === "component",
                )}
              />
            )
          ) : tab === "transfers" && !access?.canAdmin ? (
            <TransfersTable
              rows={rows as TransferRow[]}
              machineNames={machineNames}
              canCancel={!disabled}
              hasMfa={Boolean(access?.hasMfa)}
              cancel={(row, reason, key) =>
                mutate(
                  `machine-transfers/${row.id}/cancel`,
                  { reason, confirmation: true },
                  row.row_version,
                  "POST",
                  key,
                )
              }
            />
          ) : tab === "users" ? (
            <UsersTable
              rows={rows as unknown as AccountMember[]}
              canInvite={!disabled && Boolean(access?.hasMfa)}
              options={{
                branches: branches.map((b) => ({ id: b.id, name: label(b) })),
                machines: [...machineNames].map(([id, name]) => ({
                  id,
                  label: name,
                  branchId: "",
                })),
              }}
            />
          ) : (
            <Listing
              rows={rows}
              select={setSelected}
              {...(tab === "requests"
                ? { empty: "Aún no hay solicitudes de alta de máquina." }
                : {})}
            />
          )}
          {tab === "requests" && (
            <RequestEditor
              selected={selected}
              branches={branches}
              catalog={catalog}
              mutate={mutate}
              disabled={disabled}
              open={requesting && !selected}
            />
          )}
          {tab === "requests" &&
            selected &&
            ["draft", "information_required"].includes(selected.status ?? "") && (
              <Editor
                title="Enviar a revisión"
                fields={[reasonField, confirmation]}
                disabled={disabled}
                submit={(v, k) =>
                  mutate(
                    `equipment-requests/${selected.id}/submit`,
                    v,
                    selected.row_version,
                    "POST",
                    k,
                  )
                }
              />
            )}
          {tab === "templates" && (
            <CatalogPanel
              client={client}
              models={models}
              scope="OFFICIAL"
              canEdit={!disabled}
              hasMfa={Boolean(access?.hasMfa)}
            />
          )}
          {tab === "templates" && (
            <TemplatePanel
              models={models}
              catalog={catalog}
              get={get}
              mutate={mutate}
              disabled={adminDisabled}
            />
          )}
          {tab === "admin" && selected && (
            <ReviewPanel
              row={selected}
              models={models}
              get={get}
              mutate={mutate}
              disabled={adminDisabled}
            />
          )}
          {tab === "admin/accounts" && (
            <Editor
              title="Crear cuenta e invitar titular"
              disabled={adminDisabled}
              fields={[
                { key: "accountName", label: "Nombre de cuenta", required: true },
                {
                  key: "accountType",
                  label: "Tipo de titular",
                  required: true,
                  options: [
                    { value: "INDIVIDUAL", label: "Persona física" },
                    { value: "COMPANY", label: "Persona moral" },
                  ],
                },
                { key: "email", label: "Correo del titular", type: "email", required: true },
                { key: "username", label: "Usuario del titular", required: true },
                { key: "displayName", label: "Nombre del titular", required: true },
              ]}
              submit={(v, k) =>
                mutate(
                  "admin/accounts",
                  {
                    accountName: v.accountName,
                    accountType: v.accountType,
                    owner: { email: v.email, username: v.username, displayName: v.displayName },
                  },
                  undefined,
                  "POST",
                  k,
                )
              }
            />
          )}
          {tab === "admin/accounts" && selected && (
            <>
              <AccountLoader id={selected.id} get={get} mutate={mutate} disabled={adminDisabled} />
              <Editor
                title="Cambiar acceso de cuenta"
                fields={[
                  {
                    key: "mode",
                    label: "Acceso",
                    options: [
                      { value: "force-read-only", label: "Solo lectura" },
                      { value: "restore-access", label: "Activo" },
                    ],
                    required: true,
                  },
                  reasonField,
                  confirmation,
                ]}
                disabled={adminDisabled}
                submit={(v, k) =>
                  mutate(
                    `admin/accounts/${selected.id}/${String(v.mode)}`,
                    { reason: v.reason, confirmation: v.confirmation },
                    selected.row_version,
                    "POST",
                    k,
                  )
                }
              />
            </>
          )}
          {tab === "transfers" && access?.canAdmin && selected && (
            <>
              <p>
                Folio: {selected.folio}. Estado: {stateLabel(selected.status)}.
              </p>
              {["approve", "execute", "reject"].map((action) => (
                <Editor
                  key={action}
                  title={
                    {
                      approve: "Aprobar transferencia",
                      execute: "Ejecutar transferencia",
                      reject: "Rechazar transferencia",
                    }[action] ?? action
                  }
                  fields={[reasonField, confirmation]}
                  disabled={disabled || !access?.hasMfa}
                  submit={(v, k) =>
                    mutate(
                      `admin/machine-transfers/${selected.id}/${action}`,
                      v,
                      selected.row_version,
                      "POST",
                      k,
                    )
                  }
                />
              ))}
            </>
          )}
        </section>
      )}
    </PageWidth>
  );
}

export function AccountEditor({
  row,
  mutate,
  disabled,
  admin = false,
}: {
  row: Row;
  mutate: Mutation;
  disabled: boolean;
  admin?: boolean;
}) {
  const details = row.details ?? {};
  const contact = (details.contact ?? {}) as Record<string, unknown>;
  const tax = (details.taxProfile ?? {}) as Record<string, unknown>;
  const modules = (details.moduleConfiguration ?? {}) as Record<string, unknown>;
  return (
    <>
      <p>
        {row.name} · {stateLabel(row.access_mode)}
      </p>
      <Editor
        title="Datos de cuenta"
        disabled={disabled}
        fields={[
          {
            key: "displayName",
            label: "Nombre visible",
            value: String(details.displayName ?? row.name),
            required: true,
          },
          {
            key: "legalName",
            label: "Nombre o razón social",
            value: String(details.legalName ?? ""),
            required: true,
          },
          {
            key: "timezone",
            label: "Zona horaria",
            value: String(details.timezone ?? "America/Mexico_City"),
            required: true,
          },
          {
            key: "email",
            label: "Correo de contacto",
            type: "email",
            value: String(contact.email ?? ""),
            required: true,
          },
          { key: "phone", label: "Teléfono", value: String(contact.phone ?? "") },
          { key: "taxId", label: "RFC", value: String(tax.taxId ?? "") },
          {
            key: "fiscalAddress",
            label: "Domicilio fiscal",
            value: String(tax.fiscalAddress ?? ""),
          },
          ...["maintenance", "sanitation", "inventory", "commercial"].map((key, i) => ({
            key,
            label: ["Mantenimiento", "Sanidad", "Inventario", "Comercial"][i]!,
            type: "checkbox" as const,
            value: Boolean(modules[key]),
          })),
        ]}
        submit={(v, k) =>
          mutate(
            `${admin ? "admin/" : ""}accounts/${row.id}`,
            {
              displayName: v.displayName,
              legalName: v.legalName,
              timezone: v.timezone,
              currency: "MXN",
              contact: { email: v.email, phone: v.phone },
              taxProfile: { taxId: v.taxId, fiscalAddress: v.fiscalAddress },
              moduleConfiguration: {
                maintenance: v.maintenance,
                sanitation: v.sanitation,
                inventory: v.inventory,
                commercial: v.commercial,
              },
            },
            row.row_version,
            "PATCH",
            k,
          )
        }
      />
    </>
  );
}
function AccountLoader({
  id,
  get,
  mutate,
  disabled,
}: {
  id: string;
  get: (p: string) => Promise<unknown>;
  mutate: Mutation;
  disabled: boolean;
}) {
  const [row, setRow] = useState<Row>();
  useEffect(() => {
    void get(`admin/accounts/${id}`).then((v) => setRow(v as Row));
  }, [get, id]);
  return row ? (
    <AccountEditor row={row} mutate={mutate} disabled={disabled} admin />
  ) : (
    <p>Cargando cuenta…</p>
  );
}
function Dashboard({ get }: { get: (p: string) => Promise<unknown> }) {
  const [data, setData] = useState<Record<string, unknown>>();
  useEffect(() => {
    void get("admin/dashboard").then((v) => setData(v as Record<string, unknown>));
  }, [get]);
  return (
    <dl className="data-list">
      {[
        ["accounts", "Cuentas"],
        ["pending_requests", "Solicitudes pendientes"],
        ["machines", "Máquinas"],
        ["draft_templates", "Plantillas en borrador"],
        ["failed_jobs", "Calendarios con error"],
      ].map(([key, title]) => (
        <div key={key}>
          <dt>{title}</dt>
          <dd>{String(data?.[key!] ?? "…")}</dd>
        </div>
      ))}
    </dl>
  );
}

function RequestEditor({
  selected,
  branches,
  catalog,
  mutate,
  disabled,
  open = false,
}: {
  selected: Row | undefined;
  branches: Row[];
  catalog: Row[];
  mutate: Mutation;
  disabled: boolean;
  open?: boolean;
}) {
  const [files, setFiles] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const documentInput = useRef<HTMLInputElement>(null);
  const documentId = useId();
  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled) return;
    const file = new FormData(event.currentTarget).get("file");
    if (!(file instanceof File) || file.size === 0) {
      // The hidden native input cannot show its own (browser-language) validation bubble.
      setMessage("Selecciona un documento o fotografía antes de validarlo.");
      event.currentTarget.querySelector<HTMLButtonElement>(".file-picker button")?.focus();
      return;
    }
    if (file.size > 5_242_880) {
      setMessage("El archivo debe pesar como máximo 5 MiB.");
      return;
    }
    setMessage("Validando documento…");
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      let binary = "";
      for (const byte of bytes) binary += String.fromCharCode(byte);
      const result = (await mutate("equipment-files", {
        filename: file.name,
        contentType: file.type,
        contentBase64: btoa(binary),
      })) as { id: string; status: string };
      if (result.status === "clean") {
        setFiles((f) => [...f, result.id]);
        setMessage("Documento validado y listo para adjuntar.");
      } else
        setMessage(
          `Documento ${result.status === "quarantine" ? "en cuarentena; el escáner debe estar disponible" : "rechazado por el escáner"}. Referencia: ${result.id}`,
        );
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "No se pudo adjuntar.");
    }
  }
  const data = selected?.data ?? {};
  return (
    <>
      <form onSubmit={upload} className="request-document" noValidate>
        {/* C: Spanish trigger and chosen name, whatever the browser's UI language. */}
        <FilePicker
          inputRef={documentInput}
          name="file"
          label="Documento o fotografía"
          accept="application/pdf,image/jpeg,image/png"
          disabled={disabled}
          describedBy={`${documentId}-rules`}
        />
        <p id={`${documentId}-rules`} className="file-hint">
          PDF, JPEG o PNG, máximo 5 MiB.
        </p>
        <Button icon="shield" variant="primary" type="submit" disabled={disabled}>
          Validar documento
        </Button>
        <LiveRegion>{message}</LiveRegion>
      </form>
      <Editor
        key={selected?.id ?? "new"}
        title={selected ? "Editar solicitud" : "Nueva solicitud"}
        defaultOpen={open}
        disabled={
          disabled ||
          (!!selected && !["draft", "information_required"].includes(selected.status ?? ""))
        }
        fields={[
          {
            key: "branchId",
            label: "Sucursal",
            options: options(branches.filter((b) => b.status === "active")),
            value: String(data.branchId ?? ""),
            required: true,
          },
          {
            key: "manufacturerId",
            label: "Fabricante",
            options: options(catalog.filter((c) => c.kind === "manufacturer")),
            value: String(data.manufacturerId ?? ""),
          },
          { key: "modelName", label: "Modelo declarado", value: String(data.modelName ?? "") },
          { key: "serialNumber", label: "Número de serie", value: String(data.serialNumber ?? "") },
          {
            key: "capacity",
            label: "Capacidad nominal",
            type: "number",
            value: typeof data.capacity === "number" ? data.capacity : "",
          },
        ]}
        submit={(v, k) =>
          mutate(
            selected ? `equipment-requests/${selected.id}` : "equipment-requests",
            {
              ...v,
              manufacturerId: v.manufacturerId || undefined,
              capacity: v.capacity ?? undefined,
              characteristics: data.characteristics ?? {},
              fileIds: [...((data.fileIds ?? []) as string[]), ...files],
            },
            selected?.row_version,
            selected ? "PATCH" : "POST",
            k,
          )
        }
      />
      <p>
        Documentos nuevos validados: {files.length}. Guarda el borrador antes de enviarlo a
        revisión.
      </p>
    </>
  );
}

export function ReviewPanel({
  row,
  models,
  get,
  mutate,
  disabled,
}: {
  row: Row;
  models: Row[];
  get: (p: string) => Promise<unknown>;
  mutate: Mutation;
  disabled: boolean;
}) {
  const [versions, setVersions] = useState<Row[]>([]);
  const [modelId, setModelId] = useState("");
  return (
    <article>
      <h2>Revisión {row.folio}</h2>
      <p>
        Modelo declarado: {String(row.data?.modelName)}. Serie: {String(row.data?.serialNumber)}.
      </p>
      {((row.data?.fileIds ?? []) as string[]).map((id) => (
        <Button
          icon="document"
          variant="secondary"
          key={id}
          type="button"
          onClick={() =>
            void get(`equipment-files/${id}/download`).then((v) =>
              window.open((v as { url: string }).url, "_blank", "noopener,noreferrer"),
            )
          }
        >
          Abrir evidencia
        </Button>
      ))}
      {["review", "request-information", "reject"].map((a) => (
        <Editor
          key={a}
          title={
            {
              review: "Iniciar revisión",
              "request-information": "Solicitar información",
              reject: "Rechazar solicitud",
            }[a] ?? a
          }
          fields={[reasonField, confirmation]}
          disabled={disabled}
          submit={(v, k) =>
            mutate(`admin/equipment-requests/${row.id}/${a}`, v, row.row_version, "POST", k)
          }
        />
      ))}
      <label>
        Modelo técnico validado
        <select
          value={modelId}
          onChange={(e) => {
            setModelId(e.target.value);
            void get(`technical-models/${e.target.value}/template-versions`).then((v) =>
              setVersions(v as Row[]),
            );
          }}
        >
          <option value="">Selecciona modelo</option>
          {options(models).map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </label>
      <Editor
        title="Aprobar y activar máquina"
        disabled={disabled || !modelId}
        fields={[
          {
            key: "templateVersionId",
            label: "Plantilla publicada",
            required: true,
            options: versions
              .filter((v) => v.status === "published")
              .map((v) => ({ value: v.id, label: `Versión ${String(v.version_number)}` })),
          },
          {
            key: "validationMethod",
            label: "Método de validación",
            required: true,
            options: [
              { value: "documents", label: "Documentos" },
              { value: "extra_photos", label: "Fotografías adicionales" },
              { value: "video_call", label: "Videollamada" },
              { value: "site_visit", label: "Visita" },
            ],
          },
          {
            key: "reviewNotes",
            label: "Resultado de revisión (mínimo 10 caracteres)",
            type: "textarea",
            required: true,
          },
          confirmation,
        ]}
        submit={(v, k) =>
          mutate(
            `admin/equipment-requests/${row.id}/approve`,
            {
              ...v,
              technicalModelId: modelId,
              validatedFileIds: row.data?.fileIds ?? [],
              initialOperationalStatus: "off",
            },
            row.row_version,
            "POST",
            k,
          )
        }
      />
    </article>
  );
}

function TemplatePanel({
  models,
  catalog,
  get,
  mutate,
  disabled,
}: {
  models: Row[];
  catalog: Row[];
  get: (p: string) => Promise<unknown>;
  mutate: Mutation;
  disabled: boolean;
}) {
  const [modelId, setModelId] = useState("");
  const [versions, setVersions] = useState<Row[]>([]);
  const [selected, setSelected] = useState<Row>();
  const [impact, setImpact] = useState("");
  const [templateState, setTemplateState] = useState({ dirty: false, saving: false });
  const [pendingSelection, setPendingSelection] = useState<
    { modelId: string } | { version: Row } | null
  >(null);
  const versionsRequest = useRef(0);
  const [selectionMessage, setSelectionMessage] = useState("");
  function applySelection(next: NonNullable<typeof pendingSelection>) {
    setPendingSelection(null);
    setTemplateState({ dirty: false, saving: false });
    setImpact("");
    if ("version" in next) {
      setSelected(next.version);
      return;
    }
    const requestId = ++versionsRequest.current;
    setModelId(next.modelId);
    setSelected(undefined);
    setVersions([]);
    setSelectionMessage("");
    if (next.modelId)
      void get(`technical-models/${next.modelId}/template-versions`).then(
        (value) => {
          if (requestId === versionsRequest.current) setVersions(value as Row[]);
        },
        () => {
          if (requestId === versionsRequest.current)
            setSelectionMessage(
              "No fue posible cargar las versiones. Vuelve a seleccionar el modelo.",
            );
        },
      );
  }
  function requestSelection(next: NonNullable<typeof pendingSelection>) {
    if (disabled || templateState.saving) return;
    if ("version" in next && next.version.id === selected?.id) return;
    if (templateState.dirty) setPendingSelection(next);
    else applySelection(next);
  }
  return (
    <article>
      <Editor
        title="Nuevo fabricante, sistema o característica"
        disabled={disabled}
        fields={[
          {
            key: "kind",
            label: "Tipo",
            required: true,
            options: [
              { value: "manufacturer", label: "Fabricante" },
              { value: "system", label: "Sistema" },
              { value: "characteristic", label: "Característica" },
            ],
          },
          { key: "code", label: "Código (mayúsculas, números o guion)", required: true },
          { key: "name", label: "Nombre", required: true },
        ]}
        submit={(v, k) => mutate("admin/catalogs", v, undefined, "POST", k)}
      />
      <Editor
        title="Nuevo modelo técnico"
        disabled={disabled}
        fields={[
          { key: "code", label: "Código", required: true },
          { key: "name", label: "Nombre", required: true },
          {
            key: "manufacturerId",
            label: "Fabricante",
            required: true,
            options: options(catalog.filter((c) => c.kind === "manufacturer")),
          },
          { key: "nominalCapacity", label: "Capacidad nominal", type: "number", required: true },
          {
            key: "equipmentType",
            label: "Tipo de equipo",
            required: true,
            options: [
              "ice_450",
              "ice_water_450",
              "ice_900",
              "water_vending",
              "external_validated",
              "private_label",
            ].map((t) => ({ value: t, label: t.replaceAll("_", " ") })),
          },
        ]}
        submit={(v, k) =>
          mutate("admin/technical-models", { ...v, characteristics: {} }, undefined, "POST", k)
        }
      />
      <fieldset
        disabled={disabled || templateState.saving}
        aria-describedby="template-selection-state"
        style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}
      >
        <legend className="ids-visually-hidden">Seleccionar modelo y versión</legend>
        <label>
          Modelo para administrar plantillas
          <select value={modelId} onChange={(e) => requestSelection({ modelId: e.target.value })}>
            <option value="">Selecciona modelo</option>
            {options(models).map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        <Listing
          rows={versions.map((v) => ({ ...v, name: `Versión ${String(v.version_number)}` }))}
          select={(version) => requestSelection({ version })}
        />
      </fieldset>
      <LiveRegion id="template-selection-state">
        {templateState.saving
          ? "Guardando la definición. Espera el resultado antes de cambiar de modelo o versión."
          : selectionMessage}
      </LiveRegion>
      {modelId && (
        <TemplateEditor
          key={selected?.id ?? modelId}
          modelId={modelId}
          selected={selected}
          catalog={catalog}
          mutate={mutate}
          disabled={disabled}
          onStateChange={setTemplateState}
        />
      )}
      {selected && (
        <>
          <Button
            icon="search"
            variant="secondary"
            type="button"
            onClick={() =>
              void get(`admin/template-versions/${selected.id}/impact`).then((v) => {
                const x = v as { machines: number; future_activities: number };
                setImpact(
                  `${x.machines} máquinas del modelo; ${x.future_activities} actividades futuras.`,
                );
              })
            }
          >
            Consultar impacto
          </Button>
          <p role="status">{impact}</p>
          <Editor
            title={
              selected.status === "draft" ? "Publicar versión" : "Marcar versión como sustituida"
            }
            disabled={disabled || selected.status === "superseded"}
            fields={[reasonField, confirmation]}
            submit={(v, k) =>
              mutate(
                `admin/template-versions/${selected.id}/${selected.status === "draft" ? "publish" : "supersede"}`,
                v,
                selected.row_version,
                "POST",
                k,
              )
            }
          />
          {selected.status === "published" && (
            <Editor
              title="Aplicar a una máquina: solo actividades futuras"
              disabled={disabled}
              fields={[
                { key: "machineId", label: "Referencia de máquina", required: true },
                {
                  key: "version",
                  label: "Versión actual del expediente",
                  type: "number",
                  required: true,
                },
                reasonField,
                confirmation,
              ]}
              submit={(v, k) =>
                mutate(
                  `admin/machines/${String(v.machineId)}/template`,
                  {
                    templateVersionId: selected.id,
                    reason: v.reason,
                    confirmation: v.confirmation,
                  },
                  Number(v.version),
                  "POST",
                  k,
                )
              }
            />
          )}
        </>
      )}
      <Dialog
        open={pendingSelection !== null}
        onClose={() => setPendingSelection(null)}
        role="alertdialog"
        title="Tienes cambios sin guardar"
        description="Cambiar de modelo o versión descartará la definición que estás editando. Puedes seguir editando o descartarla."
        footer={
          <>
            <Button variant="secondary" onClick={() => setPendingSelection(null)}>
              Seguir editando
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                if (pendingSelection && !templateState.saving) applySelection(pendingSelection);
              }}
            >
              Descartar cambios
            </Button>
          </>
        }
      />
    </article>
  );
}
export function TemplateEditor({
  modelId,
  selected,
  catalog,
  mutate,
  disabled,
  onStateChange,
}: {
  modelId: string;
  selected: Row | undefined;
  catalog: Row[];
  mutate: Mutation;
  disabled: boolean;
  onStateChange?: (state: { dirty: boolean; saving: boolean }) => void;
}) {
  const [activities, setActivities] = useState<Record<string, unknown>[]>(() =>
    Array.isArray(selected?.definition?.activities)
      ? (selected.definition.activities as Record<string, unknown>[])
      : [],
  );
  const [guideDrafts, setGuideDrafts] = useState(() =>
    Object.fromEntries(
      activities
        .filter((activity) => activity.executionGuide)
        .map((activity) => [
          String(activity.code),
          executionGuideSchema.parse(activity.executionGuide),
        ]),
    ),
  );
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const templateAttempt = useRef<{ payload: string; key: string } | null>(null);
  const editorDisabled = disabled || saving;
  useUnsavedChanges(dirty || saving);
  useEffect(() => {
    onStateChange?.({ dirty, saving });
  }, [dirty, saving, onStateChange]);
  return (
    <>
      <Editor
        title="Agregar actividad a la nueva versión"
        disabled={editorDisabled}
        fields={[
          { key: "code", label: "Código", required: true },
          { key: "name", label: "Actividad", required: true },
          {
            key: "category",
            label: "Categoría",
            options: [
              { value: "maintenance", label: "Mantenimiento" },
              { value: "sanitation", label: "Sanidad" },
              { value: "inspection", label: "Inspección" },
            ],
            required: true,
          },
          {
            key: "triggerType",
            label: "Disparador",
            required: true,
            options: [
              { value: "time", label: "Tiempo" },
              { value: "usage", label: "Uso" },
              { value: "condition", label: "Condición" },
              { value: "event", label: "Evento" },
            ],
          },
          { key: "frequencyDays", label: "Frecuencia en días (solo por tiempo)", type: "number" },
          {
            key: "triggerDescription",
            label: "Condición de activación (uso, condición o evento)",
            type: "textarea",
          },
          {
            key: "responsibleRole",
            label: "Rol responsable",
            value: "TC",
            required: true,
            options: [
              { value: "TC", label: "Técnico" },
              { value: "OP", label: "Administrador de sucursal" },
              { value: "OW", label: "Dueño" },
            ],
          },
          {
            key: "checklist",
            label: "Puntos de revisión (uno por línea)",
            type: "textarea",
            required: true,
          },
          {
            key: "minimumFiles",
            label: "Evidencias mínimas",
            type: "number",
            value: 1,
            required: true,
          },
          {
            key: "afterHours",
            label: "Escalar tras horas",
            type: "number",
            value: 24,
            required: true,
          },
          { key: "fields", label: "Campos de captura (uno por línea)", type: "textarea" },
          {
            key: "notifyRole",
            label: "Avisar a",
            value: "OW",
            required: true,
            options: [
              { value: "OW", label: "Dueño" },
              { value: "OP", label: "Administrador de sucursal" },
            ],
          },
          {
            key: "criticality",
            label: "Criticidad",
            required: true,
            options: [
              { value: "low", label: "Baja" },
              { value: "medium", label: "Media" },
              { value: "high", label: "Alta" },
              { value: "critical", label: "Crítica" },
            ],
          },
        ]}
        submit={async (v) => {
          const activity = activityInputSchema.parse({
            code: v.code,
            name: v.name,
            category: v.category,
            frequencyDays: v.triggerType === "time" ? v.frequencyDays : null,
            triggerType: v.triggerType,
            triggerDescription: v.triggerDescription,
            responsibleRole: v.responsibleRole,
            checklist: String(v.checklist)
              .split("\n")
              .filter(Boolean)
              .map((label, i) => ({ code: `CHECK_${i + 1}`, label, required: true })),
            fields: String(v.fields)
              .split("\n")
              .filter(Boolean)
              .map((label, i) => ({ code: `FIELD_${i + 1}`, label, type: "text", required: true })),
            evidenceRules: { required: Number(v.minimumFiles) > 0, minimumFiles: v.minimumFiles },
            escalationRules: { afterHours: v.afterHours, notifyRole: v.notifyRole },
            criticality: v.criticality,
          });
          if (activities.some((a) => a.code === activity.code))
            throw new Error("El código de actividad ya existe.");
          setActivities((a) => [...a, activity]);
          setDirty(true);
        }}
      />
      <p>Actividades agregadas: {activities.map((a) => String(a.name)).join(", ") || "Ninguna"}.</p>
      {activities.map((activity, index) => (
        <details key={`guide-${String(activity.code)}`} className="equipment-editor">
          <summary>Opciones de ejecución: {String(activity.name)}</summary>
          <ExecutionGuideEditor
            disabled={editorDisabled}
            value={guideDrafts[String(activity.code)]}
            onChange={(executionGuide) => {
              setDirty(true);
              setGuideDrafts((values) => ({ ...values, [String(activity.code)]: executionGuide }));
              setActivities((values) =>
                values.map((entry, i) => (i === index ? { ...entry, executionGuide } : entry)),
              );
            }}
          />
        </details>
      ))}
      {activities.map((activity, index) => (
        <Button
          icon="close"
          variant="tertiary"
          type="button"
          disabled={editorDisabled}
          key={String(activity.code)}
          onClick={() => {
            setActivities((values) => values.filter((_, i) => i !== index));
            setGuideDrafts((values) => {
              const remaining = { ...values };
              delete remaining[String(activity.code)];
              return remaining;
            });
            setDirty(true);
          }}
        >
          Quitar {String(activity.name)}
        </Button>
      ))}
      <Editor
        title={
          selected?.status === "draft" ? "Guardar definición del borrador" : "Crear nueva versión"
        }
        disabled={editorDisabled}
        fields={[
          {
            key: "changeSummary",
            label: "Descripción del cambio (mínimo 10 caracteres)",
            type: "textarea",
            required: true,
          },
          {
            key: "systemIds",
            label: "Sistemas (permite varias selecciones)",
            multiple: true,
            value: (selected?.definition?.systems ?? []) as string[],
            options: options(catalog.filter((c) => c.kind === "system")),
            required: true,
          },
          {
            key: "componentIds",
            label: "Componentes (permite varias selecciones)",
            multiple: true,
            value: (selected?.definition?.components ?? []) as string[],
            options: options(catalog.filter((c) => c.kind === "component")),
            required: true,
          },
        ]}
        submit={async (v) => {
          const path =
            selected?.status === "draft"
              ? `admin/template-versions/${selected.id}`
              : `admin/technical-models/${modelId}/template-versions`;
          const version = selected?.status === "draft" ? selected.row_version : undefined;
          const body = {
            changeSummary: v.changeSummary,
            systems: v.systemIds,
            components: v.componentIds,
            activities,
          };
          // Options live outside Editor's form; the retry identity must cover the complete command.
          const payload = JSON.stringify({ path, version, body });
          if (templateAttempt.current?.payload !== payload)
            templateAttempt.current = { payload, key: crypto.randomUUID() };
          setSaving(true);
          try {
            const result = await mutate(
              path,
              body,
              version,
              selected?.status === "draft" ? "PATCH" : "POST",
              templateAttempt.current.key,
            );
            templateAttempt.current = null;
            setDirty(false);
            return result;
          } finally {
            setSaving(false);
          }
        }}
      />
    </>
  );
}
