import { randomUUID } from "node:crypto";
import {
  machineDetailSchema,
  machineMetadataSchema,
  operationalInputSchema,
  moveInputSchema,
  transitionInputSchema,
  updateMachineComponentSchema,
  addMachineComponentSchema,
  machineComponentTransitionSchema,
  type MachineDetail,
  type MachineComponents,
  type ErrorCode,
  type MachineMetadata,
} from "@ice24/contracts";
import type { DemoRequest } from "./api";
import { equipmentMachine, equipmentComponents, equipmentCatalog } from "./equipment";
import { at, DEMO_MODELS, demoIds } from "./fixtures";

type DemoMachineDetail = Omit<ReturnType<typeof equipmentMachine>, keyof MachineDetail> &
  MachineDetail;
type State = {
  machine: DemoMachineDetail;
  components: MachineComponents;
  events: { event_type: string; reason: string; occurred_at: string }[];
  receipts: Map<string, { fingerprint: string; result: unknown }>;
};
const runtime = globalThis as typeof globalThis & { ice24DemoMachineDetails?: Map<string, State> };
const sessions = (runtime.ice24DemoMachineDetails ??= new Map<string, State>());
function detailKey(request: DemoRequest, id: string) {
  return `${request.state.csrf}:${request.account.id}:${id}:${request.state.scenario ?? "normal"}`;
}

export function demoPartCatalog(request: DemoRequest, machineId: string) {
  const machine = request.machines.find((row) => row.id === machineId);
  if (!machine) return [];
  const components =
    sessions.get(detailKey(request, machineId))?.components ??
    equipmentComponents(request, machine);
  const current = new Set(
    components.current
      .filter((row) => row.status === "active")
      .map((row) => row.componentCatalogId),
  );
  return equipmentCatalog(request)
    .filter(
      (entry) =>
        entry.kind === "component" &&
        (!entry.data.compatibleModelIds?.length ||
          entry.data.compatibleModelIds.includes(machine.modelId)),
    )
    .map((entry) => ({
      id: entry.id,
      scope: entry.scope,
      name: entry.data.name,
      code: entry.code,
      onMachine: current.has(entry.id),
    }));
}

export function machineDetailFixture(
  request: DemoRequest,
  id: string,
): DemoMachineDetail | undefined {
  const machine = request.machines.find((row) => row.id === id);
  if (!machine) return undefined;
  const index = request.account.machines.findIndex((row) => row.id === id);
  const empty = request.state.scenario === "empty";
  const stamp = (days: number, reason: string) => ({
    changedAt: empty ? null : at(request.now, days),
    reason: empty ? null : reason,
  });
  const row = equipmentMachine(request, machine);
  const detail = machineDetailSchema.parse({
    ...row,
    branchName: request.account.branches.find((row) => row.id === machine.branchId)?.name,
    modelName: DEMO_MODELS.find((row) => row.id === machine.modelId)?.name,
    timezone: "America/Mexico_City",
    ...(empty ? { technical_status: null, sanitary_status: null, publication_status: null } : {}),
    conditionDates: {
      operational: stamp(
        -3 - index,
        [
          "Revisión terminada; equipo disponible",
          "Mantenimiento preventivo en curso",
          "Apertura del punto de venta",
          "Falla de refrigeración reportada",
        ][index % 4]!,
      ),
      technical: stamp(-7 - index * 2, "Inspección de componentes y temperatura"),
      sanitary: stamp(-2 - index, "Limpieza y revisión de depósito"),
      publication: stamp(-14 - index, "Revisión de información publicada"),
    },
  });
  // The screen schema is a projection, not the full API row used by other demo consumers.
  return Object.assign(row, detail);
}
export function demoMachineDetailResponse(
  request: DemoRequest,
  route: string,
  init: RequestInit,
): Response | null {
  const match =
    /^machines\/([0-9a-f-]{36})(?:\/(status|timeline|location-history|ownership-history|components|operational-status|moves|retire)(?:\/([0-9a-f-]{36})(?:\/(activate|deactivate))?)?)?$/.exec(
      route,
    );
  if (!match) return null;
  const method = (init.method ?? "GET").toUpperCase();
  const section = match[2];
  // Existing creation and transition commands retain their established demo behavior.
  if (
    method !== "GET" &&
    (section === "components"
      ? method !== "PATCH" && method !== "POST"
      : !["", "operational-status", "moves", "retire"].includes(section ?? ""))
  )
    return null;
  const fail = (status: number, code: ErrorCode, message: string) =>
    Response.json(
      {
        error: {
          code,
          message,
          correlationId: demoIds.correlation(204),
          timestamp: new Date(request.now).toISOString(),
        },
      },
      { status },
    );
  const fixture = machineDetailFixture(request, match[1]!);
  if (!fixture) return fail(404, "NOT_FOUND", "Máquina no disponible.");
  const write = method !== "GET";
  const decision = request.authorize(
    write
      ? section === "components"
        ? "equipment.machine-components-manage"
        : "equipment.manage"
      : "equipment.read",
    write ? "WRITE" : "READ",
    !write && request.subject.machineIds.has(fixture.id)
      ? { machineId: fixture.id }
      : { branchId: fixture.branch_id },
  );
  if (!decision.allowed)
    return fail(
      403,
      decision.reason === "account_read_only" ? "ACCOUNT_READ_ONLY" : "FORBIDDEN",
      "No tienes permiso para esta acción.",
    );
  if (
    write &&
    ["moves", "retire"].includes(section ?? "") &&
    request.subject.assuranceLevel !== "aal2"
  )
    return fail(403, "FORBIDDEN", "Verifica tu segundo factor.");
  const key = detailKey(request, fixture.id);
  let state = sessions.get(key);
  if (!state) {
    if (sessions.size >= 200) sessions.delete(sessions.keys().next().value!);
    state = {
      machine: fixture,
      components: equipmentComponents(
        request,
        request.machines.find((row) => row.id === fixture.id)!,
      ),
      events:
        request.state.scenario === "empty"
          ? []
          : [
              {
                event_type: "MACHINE_OPERATIONAL_STATUS",
                reason: fixture.conditionDates!.operational.reason!,
                occurred_at: fixture.conditionDates!.operational.changedAt!,
              },
              {
                event_type: "MACHINE_COMPONENT_ADDED",
                reason: "Sustitución del filtro de sedimentos",
                occurred_at: at(request.now, -12),
              },
              {
                event_type: "MACHINE_APPROVED",
                reason: "Instalación y pruebas de funcionamiento",
                occurred_at: fixture.installed_at!,
              },
            ],
      receipts: new Map(),
    };
    sessions.set(key, state);
  }
  if (!write) {
    if (section === "components") {
      const catalog = equipmentCatalog(request);
      return Response.json({
        ...state.components,
        current: state.components.current.map((row) => {
          const entry = catalog.find((item) => item.id === row.componentCatalogId);
          return entry
            ? {
                ...row,
                component: {
                  code: entry.code,
                  name: entry.data.name,
                  scope: entry.scope,
                  status: entry.status,
                  description: entry.data.description,
                  iconKey: entry.data.iconKey,
                  isSparePart: entry.data.isSparePart,
                  compatibleModelIds: entry.data.compatibleModelIds,
                  partNumber: entry.data.partNumber,
                  supplier: entry.data.supplier,
                },
              }
            : row;
        }),
      });
    }
    if (section === "timeline") return Response.json(state.events);
    if (section === "location-history" || section === "ownership-history")
      return Response.json(
        request.state.scenario === "empty"
          ? []
          : [
              {
                kind: section === "location-history" ? "location" : "ownership",
                valid_from: at(request.now, -190),
                valid_to: at(request.now, -60),
              },
              {
                kind: section === "location-history" ? "location" : "ownership",
                valid_from: at(request.now, -60),
                valid_to: null,
              },
            ],
      );
    if (!section) {
      // Like the real store, only /status adds names, timezone and condition dates.
      const row = { ...state.machine };
      delete row.branchName;
      delete row.modelName;
      delete row.timezone;
      delete row.conditionDates;
      return Response.json(row);
    }
    return Response.json(state.machine);
  }
  const headers = new Headers(init.headers);
  const receiptKey = headers.get("idempotency-key");
  if (!receiptKey) return fail(400, "VALIDATION_FAILED", "Falta clave de idempotencia.");
  const fingerprint = `${method}:${route}:${String(init.body)}`;
  const previous = state.receipts.get(receiptKey);
  if (previous)
    return previous.fingerprint === fingerprint
      ? Response.json(previous.result)
      : fail(409, "CONFLICT", "La solicitud ya fue utilizada.");
  let body: unknown;
  try {
    body = JSON.parse(String(init.body));
  } catch {
    return fail(400, "VALIDATION_FAILED", "Datos inválidos.");
  }
  if (section === "components" && method === "POST" && !match[3]) {
    const parsed = addMachineComponentSchema.safeParse(body);
    if (!parsed.success) return fail(400, "VALIDATION_FAILED", "Revisa el componente y el motivo.");
    const entry = equipmentCatalog(request).find(
      (item) => item.id === parsed.data.componentCatalogId && item.kind === "component",
    );
    if (!entry) return fail(404, "NOT_FOUND", "Componente no disponible.");
    if (
      state.machine.operational_status === "retired" ||
      state.components.current.some((row) => row.componentCatalogId === entry.id)
    )
      return fail(409, "CONFLICT", "No se puede agregar el componente.");
    if (
      entry.data.compatibleModelIds?.length &&
      (!fixture.model_id || !entry.data.compatibleModelIds.includes(fixture.model_id))
    )
      return fail(409, "CONFLICT", "El componente no es compatible con este modelo.");
    const row: MachineComponents["current"][number] = {
      id: randomUUID(),
      machineId: fixture.id,
      componentCatalogId: entry.id,
      component: {
        code: entry.code,
        name: entry.data.name,
        scope: entry.scope,
        status: entry.status,
        description: entry.data.description,
        iconKey: entry.data.iconKey,
        isSparePart: entry.data.isSparePart,
        compatibleModelIds: entry.data.compatibleModelIds,
        partNumber: entry.data.partNumber,
        supplier: entry.data.supplier,
      },
      origin: entry.scope === "ACCOUNT" ? "ACCOUNT_CUSTOM" : "TEMPLATE_OPTIONAL",
      status: "active",
      validFrom: new Date(request.now).toISOString(),
      validTo: null,
      actorId: request.subject.userId,
      reason: parsed.data.reason,
      version: 1,
      model: null,
      installedOn: null,
      warrantyUntil: null,
    };
    state.components.current.push(row);
    state.components.history.push(row);
    state.receipts.set(receiptKey, { fingerprint, result: row });
    return Response.json(row, { status: 201 });
  }
  const component =
    section === "components"
      ? state.components.current.find((row) => row.componentCatalogId === match[3])
      : undefined;
  if (section === "components" && !component)
    return fail(404, "NOT_FOUND", "Componente no disponible.");
  // Like the API: changing the branch needs the second factor, whatever else the edit carries.
  if (
    !section &&
    typeof body === "object" &&
    body !== null &&
    "toBranchId" in body &&
    request.subject.assuranceLevel !== "aal2"
  )
    return fail(403, "FORBIDDEN", "Verifica tu segundo factor.");
  const version = headers.get("if-match")?.replace(/^W\//, "").replaceAll('"', "");
  if (!version) return fail(400, "VALIDATION_FAILED", "Falta versión.");
  if (
    Number(version) !== (component?.version ?? state.machine.row_version) ||
    request.state.scenario === "conflict"
  )
    return fail(412, "PRECONDITION_FAILED", "El registro cambió.");
  if (state.machine.operational_status === "retired")
    return fail(409, "CONFLICT", "La máquina fue retirada.");
  const now = new Date(request.now).toISOString();
  let result: unknown;
  if (component) {
    if (match[4]) {
      const parsed = machineComponentTransitionSchema.safeParse(body);
      if (!parsed.success) return fail(400, "VALIDATION_FAILED", "Revisa el motivo.");
      const active = match[4] === "activate";
      if (
        (component.status === "active") === active ||
        (active &&
          !equipmentCatalog(request).some((entry) => entry.id === component.componentCatalogId))
      )
        return fail(409, "CONFLICT", "El estado del componente no permite el cambio.");
      const changed = {
        ...component,
        id: randomUUID(),
        status: active ? ("active" as const) : ("inactive" as const),
        version: component.version + 1,
        reason: parsed.data.reason,
        validFrom: now,
      };
      state.components = {
        ...state.components,
        current: state.components.current.map((row) => (row.id === component.id ? changed : row)),
        history: [
          ...state.components.history.map((row) =>
            row.id === component.id ? { ...row, validTo: now } : row,
          ),
          changed,
        ],
      };
      state.receipts.set(receiptKey, { fingerprint, result: changed });
      return Response.json(changed);
    }
    const parsed = updateMachineComponentSchema.safeParse(body);
    if (!parsed.success) return fail(400, "VALIDATION_FAILED", "Revisa los datos del componente.");
    const changed = {
      ...component,
      ...parsed.data,
      id: randomUUID(),
      version: component.version + 1,
      validFrom: now,
    };
    state.components = {
      ...state.components,
      current: state.components.current.map((row) => (row.id === component.id ? changed : row)),
      history: [
        ...state.components.history.map((row) =>
          row.id === component.id ? { ...row, validTo: now } : row,
        ),
        changed,
      ],
    };
    state.events.unshift({
      event_type: "MACHINE_COMPONENT_UPDATED",
      reason: parsed.data.reason,
      occurred_at: now,
    });
    result = changed;
  } else {
    const parsed = (
      section === "operational-status"
        ? operationalInputSchema
        : section === "moves"
          ? moveInputSchema
          : section === "retire"
            ? transitionInputSchema
            : machineMetadataSchema
    ).safeParse(body);
    if (!parsed.success) return fail(400, "VALIDATION_FAILED", "Revisa los datos de la máquina.");
    const value: MachineMetadata = parsed.data;
    const machine = state.machine;
    const events = state.events;
    const branch = request.account.branches.find(
      (row) => row.id === value.toBranchId && row.id !== machine.branch_id,
    );
    // Checked before any change: the edit is all or nothing.
    if (value.toBranchId && !branch) return fail(409, "CONFLICT", "Elige otra sucursal.");
    const record = (event_type: string, reason = value.reason!) => {
      machine.row_version++;
      events.unshift({ event_type, reason, occurred_at: now });
    };
    const { internalName, commercialBrand } = value;
    if (internalName !== undefined || commercialBrand !== undefined) {
      machine.data = {
        ...machine.data,
        ...(internalName !== undefined ? { internalName } : {}),
        ...(commercialBrand !== undefined ? { commercialBrand } : {}),
      };
      record("MACHINE_METADATA", "Nombre o marca actualizados");
    }
    const status = section === "retire" ? "retired" : value.status;
    if (status) {
      machine.operational_status = status;
      machine.conditionDates!.operational = { changedAt: now, reason: value.reason! };
      record(section === "retire" ? "MACHINE_RETIRE" : "MACHINE_OPERATIONAL_STATUS");
    }
    if (branch) {
      machine.branch_id = branch.id;
      machine.branchName = branch.name;
      record("MACHINE_MOVES");
    }
    machine.updated_at = now;
    result = machine;
  }
  state.receipts.set(receiptKey, { fingerprint, result: structuredClone(result) });
  return Response.json(result);
}
