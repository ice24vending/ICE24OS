import type { WorkOrder } from "@ice24/contracts";
import { canReadSanitary, sanitaryPath } from "../../features/navigation/destinations";
import { compareReading, type Reading, type SanitaryRecord } from "../../features/sanitary/model";
import { formatCivilDate } from "../../features/shared/operational-time";
import { loadAccountShell } from "../account/shell";
import { DemoRequest } from "./api";
import { demoIds } from "./fixtures";
import { isOperationScenario } from "./summary-fixtures";
import type { DemoState } from "./state";
import { loadTemplateData, requireTemplates, type TemplateMachine } from "./templates";
import { sanitation } from "./work-order-fixtures";
import { demoWorkOrders } from "./work-orders";

const supply: Reading[] = [
  {
    parameter: "pH",
    value: 7.3,
    unit: "",
    reference: { min: 6.5, max: 8.5, source: "NOM-127-SSA1-2021 · tabla 1" },
  },
  {
    parameter: "Cloro residual libre",
    value: 0.6,
    unit: "mg/L",
    reference: { min: 0.2, max: 1.5, source: "NOM-127-SSA1-2021 · 5.8.1 y tabla 9" },
  },
  {
    parameter: "Sólidos disueltos totales",
    value: 326,
    unit: "mg/L",
    reference: { max: 1000, source: "NOM-127-SSA1-2021 · tabla 2" },
  },
  {
    parameter: "Turbidez",
    value: 1.2,
    unit: "UNT",
    reference: { max: 3, source: "NOM-127-SSA1-2021 · tabla 1, nota a (desde el segundo año)" },
  },
];

export function sanitaryRecordHref(
  order: WorkOrder,
  state: DemoState | undefined,
  permissions: readonly string[],
) {
  if (
    !state ||
    state.account !== "polar" ||
    order.definition.category !== "sanitation" ||
    !canReadSanitary(permissions) ||
    state.scenario === "empty" ||
    state.scenario === "forbidden" ||
    state.maintenance === "empty" ||
    isOperationScenario(state) ||
    order.id !== sanitation.orderId ||
    order.machineId !== sanitation.machineId ||
    (state.focus?.branchId && state.focus.branchId !== order.branchId) ||
    (state.focus?.machineId && state.focus.machineId !== order.machineId)
  )
    return undefined;
  return `${sanitaryPath("bitacora")}/${sanitation.recordId}`;
}

// Fixture keys belong to the machine, independent of list position, active branch or viewer.
function examples(machine: TemplateMachine, order: WorkOrder | undefined): SanitaryRecord[] {
  const records: SanitaryRecord[] = [];
  const key = machine.code;
  const ice = machine.id === demoIds.machine(2) || machine.id === demoIds.machine(5);
  const water = machine.id === demoIds.machine(4) || machine.id === demoIds.machine(6);
  if (order && machine.id === order.machineId) {
    records.push({
      section: "bitacora",
      id: sanitation.recordId,
      title: order.definition.name,
      type: "Limpieza y sanitización",
      machine,
      date: order.createdAt,
      responsible: order.assigneeName,
      order: { id: order.id, folio: order.folio },
      result: { label: "Registrada", tone: "info" },
      fields: {
        "Área o equipo": "Depósito de hielo",
        Producto: "Espuma Nube Demo",
        Concentración: "1 % (ejemplo ficticio)",
        Observaciones: "Sin residuos visibles en las paredes del depósito.",
      },
      evidence: "Fotos de antes y después del depósito en el cierre de la orden.",
      followUp: "Revisar el depósito en la próxima limpieza del 7 de noviembre.",
    });
  }
  if (ice || water) {
    const sample = ice ? "Hielo preenvasado" : "Agua envasada";
    const reading: Reading = {
      parameter: "Turbidez",
      value: ice ? 1.6 : 3.7,
      unit: "UNT",
      reference: { max: 3, source: "NOM-201-SSA1-2015 · 5.1.5.1.1" + (ice ? " y 5.2.2.1" : "") },
    };
    records.push({
      id: `muestra-${key}`,
      section: "analisis",
      title: sample,
      type: "Análisis físico",
      machine,
      date: "2026-11-02",
      responsible: "Vera Linar",
      readings: [reading],
      result: compareReading(reading),
      fields: {
        "Tipo de muestra": sample,
        Laboratorio: "Laboratorio ficticio Bruma Norte",
        "Próximo muestreo": formatCivilDate(ice ? "2026-12-02" : "2026-11-05"),
      },
      evidence: `Informe ficticio LAB-${key} · Muestra del lote de noviembre.`,
      followUp: ice
        ? "Programar la siguiente toma con el laboratorio."
        : "Revisar la filtración y repetir el muestreo.",
    });
    records.push({
      id: `revision-${key}`,
      section: "verificaciones",
      title: ice ? "Etiqueta de lote ilegible" : "Turbidez elevada en agua envasada",
      type: ice ? "Hallazgo" : "Incidencia",
      machine,
      date: "2026-11-02",
      responsible: "Leo Fronda",
      result: ice ? { label: "Cerrada", tone: "success" } : { label: "Abierta", tone: "warning" },
      fields: { "Fecha de cierre": ice ? formatCivilDate("2026-11-03") : "Pendiente" },
      evidence: ice
        ? "Foto de la etiqueta sustituida con el lote visible."
        : `Informe ficticio LAB-${key} · Lectura por encima de la referencia.`,
      followUp: ice
        ? "Se repuso la etiqueta y se verificó su lectura."
        : "Revisar el filtro. Adjuntar la nueva lectura antes de cerrar la incidencia.",
    });
  }
  if (water || ice || machine.id === demoIds.machine(1)) {
    records.push({
      id: `lectura-${key}`,
      section: "bitacora",
      title: "Calidad del agua de entrada",
      type: "Lectura de agua",
      machine,
      date: "2026-10-30",
      responsible: "Vera Linar",
      result: { label: "Registrada", tone: "info" },
      readings: supply,
      fields: {
        "Punto de muestreo": "Toma de abastecimiento de agua clorada, antes de la filtración",
      },
      evidence: `Hoja de lecturas MED-${key} del medidor de campo.`,
      followUp: "Comparar las lecturas en la siguiente visita.",
    });
  }
  return records;
}

export async function loadSanitary() {
  const { session, state } = await requireTemplates();
  const [data, shell] = await Promise.all([
    loadTemplateData({ example: "base" }),
    loadAccountShell(session),
  ]);
  const permissions = shell.capabilities?.permissions ?? [];
  const allowed = canReadSanitary(permissions);
  const request = new DemoRequest(state, Date.now());
  const machines = allowed
    ? data.machines.filter(
        (m) =>
          (!shell.selector.branch ||
            request.machines.some(
              (item) => item.id === m.id && item.branchId === shell.selector.branch?.id,
            )) &&
          (!shell.selector.machine || shell.selector.machine.id === m.id),
      )
    : [];
  const order = machines.some((m) => m.id === sanitation.machineId)
    ? demoWorkOrders(request).find((item) => sanitaryRecordHref(item, state, permissions))
    : undefined;
  const records = machines.flatMap((m) => examples(m, order));
  return {
    data: {
      ...data,
      machines,
      failure: data.failure ?? (allowed ? null : { kind: "forbidden" as const }),
    },
    records,
    canRegister:
      allowed &&
      shell.mode === "ACTIVE" &&
      !data.readOnly &&
      permissions.includes("maintenance.orders-review") &&
      permissions.includes("files.upload"),
  };
}
