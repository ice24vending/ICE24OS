"use client";

import { useCallback, useRef, useState, type FormEvent } from "react";
import {
  Button,
  Dialog,
  FilterPanel,
  FilterTextField,
  LiveRegion,
  Panel,
  SegmentedControl,
  Select,
  Table,
} from "@ice24/ui";
import {
  accountCatalogPageSchema,
  catalogEntrySchema,
  catalogInputSchema,
  createAccountCatalogEntrySchema,
  updateAccountCatalogEntrySchema,
  updateOfficialCatalogEntrySchema,
  type AccountCatalogEntry,
  type CatalogEntry,
} from "@ice24/contracts";
import type { EquipmentClient } from "./configuration-client";
import { SectionState } from "./configuration-ui";
import { useResource } from "./machine-configuration";
import { useUnsavedChanges } from "../context/unsaved-changes";
import { toFailure, type Failure } from "../../components/system-state/failure";
import {
  CatalogMetadataDetails,
  CatalogMetadataFields,
  ComponentIconView,
  catalogModelName,
  readCatalogMetadata,
  type CatalogModel,
} from "./catalog-metadata";

type Entry = CatalogEntry;
const fromOwn = (entry: AccountCatalogEntry): Entry => ({
  id: entry.id,
  code: entry.code,
  kind: entry.kind,
  scope: entry.scope,
  row_version: entry.version,
  status: entry.status,
  data: {
    name: entry.name,
    description: entry.description,
    unit: entry.unit,
    ...(entry.maintenanceActivity ? { maintenanceActivity: entry.maintenanceActivity } : {}),
    iconKey: entry.iconKey,
    isSparePart: entry.isSparePart,
    compatibleModelIds: entry.compatibleModelIds,
    partNumber: entry.partNumber,
    supplier: entry.supplier,
  },
});

/** One catalog, two existing authorization scopes. All account pages are loaded before filtering. */
export function CatalogPanel({
  client,
  models,
  scope = "ACCOUNT",
  canEdit,
  hasMfa = true,
}: {
  client: EquipmentClient;
  models: CatalogModel[];
  scope?: "ACCOUNT" | "OFFICIAL";
  canEdit: boolean;
  hasMfa?: boolean;
}) {
  const load = useCallback(async () => {
    const official = catalogEntrySchema
      .array()
      .parse(await client.get("catalogs"))
      .filter((row) => row.scope === "OFFICIAL" && row.kind === "component");
    if (scope === "OFFICIAL") return official;
    const own: Entry[] = [];
    let cursor: string | null = null;
    do {
      const page = accountCatalogPageSchema.parse(
        await client.get(
          `account-catalog-entries?limit=100${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`,
        ),
      );
      own.push(...page.items.filter((item) => item.kind === "component").map(fromOwn));
      cursor = page.page.nextCursor;
    } while (cursor);
    return [...official, ...own];
  }, [client, scope]);
  const { data, failure, reload } = useResource(load);
  const [savedEntries, setSavedEntries] = useState<Entry[]>([]);
  const [selected, setSelected] = useState<Entry | "new" | null>(null);
  const [query, setQuery] = useState("");
  const [model, setModel] = useState("");
  const [origin, setOrigin] = useState("");
  const [view, setView] = useState("all");
  const [message, setMessage] = useState("");
  // Apply confirmed responses immediately; a slower list refresh must not reopen a stale version.
  const entries = new Map((data ?? []).map((entry) => [entry.id, entry]));
  for (const entry of savedEntries)
    if ((entries.get(entry.id)?.row_version ?? 0) <= entry.row_version)
      entries.set(entry.id, entry);
  const filtered = [...entries.values()].filter(
    (entry) =>
      (!query ||
        `${entry.code} ${entry.data.name} ${entry.data.description ?? ""} ${entry.data.partNumber ?? ""}`
          .toLocaleLowerCase("es")
          .includes(query.toLocaleLowerCase("es"))) &&
      (!model || entry.data.compatibleModelIds?.includes(model)) &&
      (!origin || entry.scope === origin) &&
      (view !== "spares" || entry.data.isSparePart),
  );
  const chips = [
    ...(query ? [{ id: "query", label: `Buscar: ${query}`, onRemove: () => setQuery("") }] : []),
    ...(model
      ? [
          {
            id: "model",
            label: `Modelo: ${catalogModelName(models.find((row) => row.id === model)!)}`,
            onRemove: () => setModel(""),
          },
        ]
      : []),
    ...(origin
      ? [
          {
            id: "origin",
            label: `Procedencia: ${origin === "OFFICIAL" ? "ICE24" : "Propio"}`,
            onRemove: () => setOrigin(""),
          },
        ]
      : []),
  ];
  return (
    <section aria-label="Administrar componentes y refacciones" className="catalog-panel">
      <div className="catalog-heading">
        <div>
          <h2>Componentes y refacciones</h2>
          <p>
            {scope === "OFFICIAL"
              ? "Catálogo oficial ICE24 por modelo."
              : "Catálogo ICE24 y componentes propios, visibles sólo en tu cuenta."}
          </p>
        </div>
        {canEdit && (
          <Button icon="plus" onClick={() => setSelected("new")}>
            Crear {scope === "OFFICIAL" ? "componente ICE24" : "componente propio"}
          </Button>
        )}
      </div>
      <SegmentedControl
        label="Mostrar en el catálogo"
        value={view}
        onChange={setView}
        options={[
          { value: "all", label: "Todos" },
          { value: "spares", label: "Refacciones" },
        ]}
      />
      <FilterPanel
        chips={chips}
        onClear={() => {
          setQuery("");
          setModel("");
          setOrigin("");
        }}
      >
        <FilterTextField
          label="Buscar componente"
          type="search"
          value={query}
          onValueChange={setQuery}
          placeholder="Nombre o número de parte"
        />
        <Select
          label="Modelo compatible"
          value={model}
          onChange={(event) => setModel(event.target.value)}
          options={[
            { value: "", label: "Todos los modelos" },
            ...models.map((row) => ({ value: row.id, label: catalogModelName(row) })),
          ]}
        />
        {scope === "ACCOUNT" && (
          <Select
            label="Procedencia"
            value={origin}
            onChange={(event) => setOrigin(event.target.value)}
            options={[
              { value: "", label: "Todas" },
              { value: "OFFICIAL", label: "ICE24" },
              { value: "ACCOUNT", label: "Propio" },
            ]}
          />
        )}
      </FilterPanel>
      {!data || failure ? (
        <SectionState failure={failure} onRetry={reload} />
      ) : (
        <Table
          caption="Catálogo de componentes y refacciones"
          captionHidden
          rows={filtered}
          getRowId={(row) => row.id}
          columns={[
            {
              id: "name",
              header: "Componente",
              mobile: "title",
              cell: (row) => (
                <>
                  <ComponentIconView iconKey={row.data.iconKey} /> <strong>{row.data.name}</strong>
                  <p className="catalog-description">
                    {row.data.description || "Sin descripción registrada."}
                  </p>
                </>
              ),
            },
            {
              id: "origin",
              header: "Procedencia",
              cell: (row) => (row.scope === "OFFICIAL" ? "ICE24" : "Propio"),
            },
            {
              id: "type",
              header: "Uso",
              cell: (row) => (row.data.isSparePart ? "Componente · Refacción" : "Componente"),
            },
            {
              id: "state",
              header: "Estado",
              cell: (row) => (row.status === "active" ? "Activo" : "Retirado"),
            },
          ]}
          rowActions={(row) => (
            <Button
              variant="tertiary"
              icon="chevron-right"
              aria-label={`Ver ${row.data.name}`}
              onClick={() => setSelected(row)}
            >
              Ver
            </Button>
          )}
          empty={<p>No hay componentes que coincidan con estos filtros.</p>}
        />
      )}
      <LiveRegion>{message}</LiveRegion>
      {selected && (
        <CatalogEntryPanel
          key={selected === "new" ? "new" : selected.id}
          entry={selected === "new" ? undefined : selected}
          client={client}
          models={models}
          scope={scope}
          canEdit={canEdit && (selected === "new" || selected.scope === scope)}
          hasMfa={hasMfa}
          onClose={() => setSelected(null)}
          onSaved={(text, saved) => {
            setSavedEntries((entries) => [...entries.filter((row) => row.id !== saved.id), saved]);
            setSelected(null);
            setMessage(text);
            reload();
          }}
        />
      )}
    </section>
  );
}

function CatalogEntryPanel({
  entry,
  client,
  models,
  scope,
  canEdit,
  hasMfa,
  onClose,
  onSaved,
}: {
  entry?: Entry | undefined;
  client: EquipmentClient;
  models: CatalogModel[];
  scope: "OFFICIAL" | "ACCOUNT";
  canEdit: boolean;
  hasMfa: boolean;
  onClose: () => void;
  onSaved: (message: string, entry: Entry) => void;
}) {
  const [editing, setEditing] = useState(!entry);
  const [retiring, setRetiring] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [discard, setDiscard] = useState(false);
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<Failure>();
  const last = useRef({ body: "", key: "" });
  useUnsavedChanges(dirty);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !canEdit) return;
    const form = new FormData(event.currentTarget);
    setFailure(undefined);
    try {
      const values = {
        name: String(form.get("name") ?? ""),
        ...readCatalogMetadata(form),
        ...(entry?.data.unit ? { unit: entry.data.unit } : {}),
        ...(scope === "ACCOUNT" && entry?.data.maintenanceActivity
          ? { maintenanceActivity: entry.data.maintenanceActivity }
          : {}),
      };
      const input = retiring
        ? { reason: String(form.get("reason")), confirmation: form.has("confirmation") }
        : entry
          ? (scope === "OFFICIAL"
              ? updateOfficialCatalogEntrySchema
              : updateAccountCatalogEntrySchema
            ).parse(values)
          : (scope === "OFFICIAL" ? catalogInputSchema : createAccountCatalogEntrySchema).parse({
              ...values,
              code: String(form.get("code")).trim().toUpperCase(),
              kind: "component",
            });
      const body = JSON.stringify(input);
      if (last.current.body !== body) last.current = { body, key: crypto.randomUUID() };
      setPending(true);
      const base = scope === "OFFICIAL" ? "admin/catalogs" : "account-catalog-entries";
      const response = await client.send(
        `${base}${entry ? `/${entry.id}` : ""}${retiring ? "/retire" : ""}`,
        input,
        {
          method: entry && !retiring ? "PATCH" : "POST",
          version: entry?.row_version,
          key: last.current.key,
        },
      );
      setDirty(false);
      onSaved(
        retiring
          ? "Componente retirado. Se conserva su historial."
          : "Componente guardado en el catálogo.",
        scope === "OFFICIAL"
          ? catalogEntrySchema.parse(response)
          : fromOwn(accountCatalogPageSchema.shape.items.element.parse(response)),
      );
    } catch (error) {
      setFailure(
        error instanceof Error && error.name === "ZodError"
          ? {
              kind: "error",
              status: 400,
              message:
                "Revisa los datos. Una refacción necesita descripción y al menos un modelo compatible.",
            }
          : toFailure(error, "No fue posible guardar el componente."),
      );
    } finally {
      setPending(false);
    }
  }
  return (
    <>
      <Panel
        open
        mode="tarea"
        className="equipment-shell catalog-entry-panel"
        title={
          retiring
            ? `Retirar ${entry?.data.name}`
            : editing
              ? entry
                ? "Editar componente"
                : "Crear componente"
              : entry?.data.name
        }
        dismissible={!pending}
        onClose={() => (dirty ? setDiscard(true) : onClose())}
      >
        <p>
          Procedencia: {entry?.scope === "OFFICIAL" || scope === "OFFICIAL" ? "ICE24" : "Propio"}
        </p>
        {entry && !editing && !retiring ? (
          <>
            <ComponentIconView iconKey={entry.data.iconKey} />
            <p>
              {entry.code} · Versión {entry.row_version} ·{" "}
              {entry.status === "active" ? "Activo" : "Retirado"}
            </p>
            <CatalogMetadataDetails data={entry.data} models={models} />
            {entry.data.maintenanceActivity && (
              <p>
                Actividad: {entry.data.maintenanceActivity.name}. Su definición se conserva al
                editar estos datos.
              </p>
            )}
            {canEdit && entry.status === "active" && (
              <div className="config-actions">
                <Button
                  icon="edit"
                  onClick={() => setEditing(true)}
                  disabled={scope === "OFFICIAL" && !hasMfa}
                >
                  Editar componente
                </Button>
                <Button icon="archive" onClick={() => setRetiring(true)} disabled={!hasMfa}>
                  Retirar componente
                </Button>
              </div>
            )}
            {!canEdit && (
              <p>
                Consulta disponible. Sólo {entry.scope === "OFFICIAL" ? "ICE24" : "el Dueño"} puede
                editar esta entrada.
              </p>
            )}
          </>
        ) : (
          <form onSubmit={(event) => void save(event)} onChange={() => setDirty(true)}>
            <fieldset
              disabled={pending || !canEdit || ((scope === "OFFICIAL" || retiring) && !hasMfa)}
              className="catalog-form"
            >
              <legend className="ids-visually-hidden">Datos del componente</legend>
              {retiring ? (
                <>
                  <p>
                    Dejará de estar disponible para nuevas asociaciones. El historial y las
                    definiciones publicadas se conservan.
                  </p>
                  <label>
                    Motivo del retiro
                    <textarea name="reason" required minLength={10} maxLength={2000} />
                  </label>
                  <label className="config-check">
                    <input type="checkbox" name="confirmation" required />
                    Confirmo el retiro de este componente
                  </label>
                </>
              ) : (
                <>
                  {!entry && (
                    <label>
                      Código
                      <input name="code" required maxLength={40} pattern="[A-Za-z0-9_\-]{2,40}" />
                    </label>
                  )}
                  <label>
                    Nombre
                    <input
                      name="name"
                      required
                      maxLength={200}
                      defaultValue={entry?.data.name ?? ""}
                    />
                  </label>
                  <CatalogMetadataFields data={entry?.data} models={models} />
                </>
              )}
              <Button
                variant="primary"
                type="submit"
                icon={retiring ? "archive" : "save"}
                loading={pending}
              >
                {retiring ? "Confirmar retiro" : "Guardar cambios"}
              </Button>
            </fieldset>
          </form>
        )}
        {!hasMfa && canEdit && (
          <p>
            Para editar el catálogo ICE24 o retirar componentes,{" "}
            <a href="/access/mfa">verifica tu segundo factor</a>.
          </p>
        )}
        {pending && <LiveRegion>Guardando. Espera el resultado antes de cerrar.</LiveRegion>}
        {failure && <SectionState failure={failure} onRetry={() => setFailure(undefined)} />}
      </Panel>
      <Dialog
        open={discard}
        title="Descartar cambios"
        onClose={() => setDiscard(false)}
        footer={
          <>
            <Button onClick={() => setDiscard(false)}>Seguir editando</Button>
            <Button onClick={onClose}>Descartar cambios</Button>
          </>
        }
      >
        <p>Los cambios sin guardar se perderán.</p>
      </Dialog>
    </>
  );
}
