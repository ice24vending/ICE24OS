// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import {
  activityInputSchema,
  createAccountCatalogEntrySchema,
  templateInputSchema,
} from "@ice24/contracts";
import { hasUnsavedChanges } from "../context/unsaved-changes";
import { EquipmentWorkspace, TemplateEditor, type Mutation, type Row } from "./workspace";
import { MachineComponentsPanel } from "./machine-configuration";
import { createEquipmentClient } from "./configuration-client";

const id = (n: number) => `30000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const activity = activityInputSchema.parse({
  code: "CLEAN",
  name: "Limpieza ficticia",
  category: "maintenance",
  triggerType: "time",
  frequencyDays: 7,
  triggerDescription: "",
  responsibleRole: "TC",
  checklist: [{ code: "CHECK", label: "Paso ficticio", required: true }],
  fields: [],
  evidenceRules: { required: false, minimumFiles: 0 },
  escalationRules: { afterHours: 24, notifyRole: "OW" },
  criticality: "medium",
  executionGuide: {
    version: 1,
    diagnosis: [{ code: "OBSERVED", label: "Respuesta ficticia inicial" }],
    activitiesPerformed: [],
    tests: [],
    recommendation: [],
  },
});
const selected = (): Row => ({
  id: id(1),
  row_version: 2,
  status: "published",
  definition: { activities: [structuredClone(activity)], systems: [id(2)], components: [id(3)] },
});
const catalog: Row[] = [
  { id: id(2), row_version: 1, kind: "system", name: "Sistema ficticio" },
  { id: id(3), row_version: 1, kind: "component", name: "Componente ficticio" },
];
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("keys retries by the complete definition and blocks guide edits while its version is saving", async () => {
  const user = userEvent.setup();
  const original = selected();
  const preserved = structuredClone(original);
  let resolve!: (value: unknown) => void;
  let reject!: (reason: Error) => void;
  const mutate = vi.fn<Mutation>(
    () =>
      new Promise((ok, fail) => {
        resolve = ok;
        reject = fail;
      }),
  );
  render(
    <TemplateEditor
      modelId={id(4)}
      selected={original}
      catalog={catalog}
      mutate={mutate}
      disabled={false}
    />,
  );
  await user.click(
    screen.getByText("Opciones de ejecución: Limpieza ficticia", { selector: "summary" }),
  );
  const answer = screen.getByRole("textbox", { name: "Respuesta ofrecida" });
  fireEvent.change(answer, { target: { value: "Respuesta ficticia corregida" } });
  expect(hasUnsavedChanges()).toBe(true);
  await user.click(screen.getByText("Crear nueva versión", { selector: "summary" }));
  const final = screen.getByRole("group", { name: "Crear nueva versión" });
  fireEvent.change(within(final).getByLabelText("Descripción del cambio (mínimo 10 caracteres)"), {
    target: { value: "Cambio ficticio de guía" },
  });
  await user.click(within(final).getByRole("button", { name: "Guardar" }));
  await waitFor(() => expect(mutate).toHaveBeenCalledTimes(1));
  expect(answer.matches(":disabled")).toBe(true);
  expect(
    screen.getByRole("button", { name: "Quitar Limpieza ficticia" }).matches(":disabled"),
  ).toBe(true);
  await act(async () => {
    reject(new Error("Respuesta no recibida"));
  });
  await screen.findByText("Respuesta no recibida");
  expect(answer.matches(":disabled")).toBe(false);
  await user.click(within(final).getByRole("button", { name: "Guardar" }));
  await waitFor(() => expect(mutate).toHaveBeenCalledTimes(2));
  expect(mutate.mock.calls[1]![4]).toBe(mutate.mock.calls[0]![4]);
  await act(async () => {
    reject(new Error("Respuesta no recibida"));
  });
  fireEvent.change(answer, { target: { value: "Segunda respuesta ficticia corregida" } });
  await user.click(within(final).getByRole("button", { name: "Guardar" }));
  await waitFor(() => expect(mutate).toHaveBeenCalledTimes(3));
  expect(mutate.mock.calls[2]![4]).not.toBe(mutate.mock.calls[1]![4]);
  const sent = templateInputSchema.parse(mutate.mock.calls[2]![1]);
  expect(sent.activities[0]!.executionGuide?.diagnosis[0]?.label).toBe(
    "Segunda respuesta ficticia corregida",
  );
  await act(async () => {
    resolve({});
  });
  await screen.findByText("Guardado correctamente.");
  expect(hasUnsavedChanges()).toBe(false);
  expect(original).toEqual(preserved);
});

it("does not resurrect removed guide drafts when an activity code is reused", async () => {
  const user = userEvent.setup();
  const mutate = vi.fn<Mutation>().mockResolvedValue({});
  render(
    <TemplateEditor
      modelId={id(4)}
      selected={selected()}
      catalog={catalog}
      mutate={mutate}
      disabled={false}
    />,
  );
  await user.click(screen.getByRole("button", { name: "Quitar Limpieza ficticia" }));
  await user.click(
    screen.getByText("Agregar actividad a la nueva versión", { selector: "summary" }),
  );
  const add = screen.getByRole("group", { name: "Agregar actividad a la nueva versión" });
  for (const [label, value] of [
    ["Código", "CLEAN"],
    ["Actividad", "Actividad ficticia nueva"],
    ["Frecuencia en días (solo por tiempo)", "7"],
    ["Puntos de revisión (uno por línea)", "Paso nuevo ficticio"],
  ])
    fireEvent.change(within(add).getByLabelText(label!), { target: { value } });
  await user.selectOptions(within(add).getByLabelText("Categoría"), "maintenance");
  await user.selectOptions(within(add).getByLabelText("Disparador"), "time");
  await user.selectOptions(within(add).getByLabelText("Criticidad"), "medium");
  await user.click(within(add).getByRole("button", { name: "Guardar" }));
  await user.click(
    await screen.findByText("Opciones de ejecución: Actividad ficticia nueva", {
      selector: "summary",
    }),
  );
  expect(screen.getByRole("button", { name: "Agregar opciones de ejecución" })).toBeDefined();
  expect(screen.queryByDisplayValue("Respuesta ficticia inicial")).toBeNull();
  await user.click(screen.getByText("Crear nueva versión", { selector: "summary" }));
  const final = screen.getByRole("group", { name: "Crear nueva versión" });
  fireEvent.change(within(final).getByLabelText("Descripción del cambio (mínimo 10 caracteres)"), {
    target: { value: "Reemplazo ficticio de actividad" },
  });
  await user.click(within(final).getByRole("button", { name: "Guardar" }));
  await waitFor(() => expect(mutate).toHaveBeenCalledOnce());
  expect(
    templateInputSchema.parse(mutate.mock.calls[0]![1]).activities[0]?.executionGuide,
  ).toBeUndefined();
});

it("includes owner-authored options in account activity payloads and retry keys without default answers", async () => {
  const user = userEvent.setup();
  const writes: { path: string; body: unknown; key: string }[] = [];
  let accept = false;
  let release!: () => void;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string, init?: RequestInit) => {
      if (!init?.body) {
        const path = new URL(input, "http://local").searchParams.get("path");
        return Response.json(
          path === "catalogs" || path === "technical-models"
            ? []
            : { machineId: id(9), current: [], history: [] },
        );
      }
      const form = init.body as FormData;
      const path = String(form.get("path"));
      writes.push({
        path,
        body: JSON.parse(String(form.get("body"))),
        key: String(form.get("key")),
      });
      if (path === "account-catalog-entries") {
        if (!accept) return Response.json({ message: "No se recibió el cambio" }, { status: 503 });
        await new Promise<void>((resolve) => {
          release = resolve;
        });
        return Response.json({ id: id(10) }, { status: 201 });
      }
      return Response.json({});
    }),
  );
  render(
    <MachineComponentsPanel
      machineId={id(9)}
      client={createEquipmentClient("context", "csrf")}
      mode="edit"
      canCreateOwn
    />,
  );
  await user.click(await screen.findByText("Crear componente propio", { selector: "summary" }));
  const form = screen.getByRole("group", { name: "Crear componente propio" });
  for (const [label, value] of [
    ["Código del componente", "TEST"],
    ["Nombre", "Componente ficticio"],
    ["Código de la actividad", "TEST_SERVICE"],
    ["Nombre de la actividad", "Servicio ficticio"],
    ["Cada", "2"],
    ["Pasos del checklist (uno por línea)", "Paso ficticio"],
    ["Motivo del cambio (al menos 10 caracteres)", "Alta ficticia con guía"],
  ])
    fireEvent.change(within(form).getByLabelText(label!), { target: { value } });
  await user.click(
    within(form).getByRole("checkbox", {
      name: "Confirmo que revisé los datos y deseo aplicar este cambio",
    }),
  );
  await user.click(within(form).getByRole("button", { name: "Agregar opciones de ejecución" }));
  expect(hasUnsavedChanges()).toBe(true);
  await user.click(within(form).getByRole("button", { name: "Agregar opción de Diagnóstico" }));
  const answer = within(form).getByRole("textbox", { name: "Respuesta ofrecida" });
  fireEvent.change(answer, { target: { value: "Diagnóstico ficticio" } });
  await user.click(within(form).getByRole("button", { name: "Crear y agregar a la máquina" }));
  await screen.findByText("No se recibió el cambio");
  const first = createAccountCatalogEntrySchema.parse(writes[0]!.body);
  expect(first.maintenanceActivity?.executionGuide?.diagnosis[0]?.label).toBe(
    "Diagnóstico ficticio",
  );
  expect(first.maintenanceActivity?.executionGuide?.allowNoRecommendation).toBeUndefined();
  await user.click(within(form).getByRole("button", { name: "Crear y agregar a la máquina" }));
  await waitFor(() => expect(writes).toHaveLength(2));
  expect(writes[1]!.key).toBe(writes[0]!.key);
  await screen.findByText("No se recibió el cambio");
  fireEvent.change(answer, { target: { value: "Diagnóstico ficticio editado" } });
  accept = true;
  await user.click(within(form).getByRole("button", { name: "Crear y agregar a la máquina" }));
  await waitFor(() => expect(writes).toHaveLength(3));
  expect(writes[2]!.key).not.toBe(writes[1]!.key);
  expect(answer.matches(":disabled")).toBe(true);
  await act(async () => {
    release();
  });
  await screen.findByText(/Componente propio creado y agregado/);
  expect(hasUnsavedChanges()).toBe(false);
  expect(within(form).getByRole("button", { name: "Agregar opciones de ejecución" })).toBeDefined();
  expect(writes[3]?.path).toBe(`machines/${id(9)}/components`);
});

function workspaceFixture() {
  let finishSave!: (response: Response) => void;
  const fetch = vi.fn(async (input: string, init?: RequestInit) => {
    if (init?.body)
      return new Promise<Response>((resolve) => {
        finishSave = resolve;
      });
    const path = new URL(input, "http://local").searchParams.get("path");
    if (path === "equipment-workspace")
      return Response.json({
        accountId: id(20),
        accessMode: "ACTIVE",
        canManage: true,
        canAdmin: true,
        hasMfa: true,
        accountWide: true,
      });
    if (path === "catalogs") return Response.json(catalog);
    if (path === "technical-models")
      return Response.json([
        { id: id(4), row_version: 1, name: "Modelo ficticio A" },
        { id: id(5), row_version: 1, name: "Modelo ficticio B" },
      ]);
    if (path?.endsWith("template-versions"))
      return Response.json([
        { ...selected(), version_number: 1 },
        { ...selected(), id: id(6), version_number: 2 },
      ]);
    return Response.json([]);
  });
  vi.stubGlobal("fetch", fetch);
  return { fetch, finishSave: (response: Response) => finishSave(response) };
}
async function openWorkspaceGuide() {
  const user = userEvent.setup();
  render(
    <EquipmentWorkspace
      csrfToken="csrf"
      contextId="context"
      section="ice24"
      initialTab="templates"
    />,
  );
  const model = await screen.findByLabelText("Modelo para administrar plantillas");
  await user.selectOptions(model, id(4));
  const firstRow = (await screen.findByText("Versión 1")).closest("li")!;
  await user.click(within(firstRow).getByRole("button", { name: "Ver / editar" }));
  await user.click(
    screen.getByText("Opciones de ejecución: Limpieza ficticia", { selector: "summary" }),
  );
  const answer = screen.getByRole("textbox", { name: "Respuesta ofrecida" });
  fireEvent.change(answer, { target: { value: "Borrador ficticio aún sin guardar" } });
  return { user, model, answer };
}

it.each(["modelo", "versión"] as const)(
  "asks before replacing a dirty guide by another %s and supports keeping or discarding",
  async (target) => {
    workspaceFixture();
    const { user, model } = await openWorkspaceGuide();
    const switchSelection = async () => {
      if (target === "modelo") await user.selectOptions(model, id(5));
      else
        await user.click(
          within(screen.getByText("Versión 2").closest("li")!).getByRole("button", {
            name: "Ver / editar",
          }),
        );
    };
    await switchSelection();
    expect(screen.getByRole("alertdialog", { name: "Tienes cambios sin guardar" })).toBeDefined();
    expect((model as HTMLSelectElement).value).toBe(id(4));
    expect(screen.getByDisplayValue("Borrador ficticio aún sin guardar")).toBeDefined();
    await user.click(screen.getByRole("button", { name: "Seguir editando" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(screen.getByDisplayValue("Borrador ficticio aún sin guardar")).toBeDefined();
    expect(hasUnsavedChanges()).toBe(true);
    await switchSelection();
    await user.click(screen.getByRole("button", { name: "Descartar cambios" }));
    await waitFor(() =>
      expect(screen.queryByDisplayValue("Borrador ficticio aún sin guardar")).toBeNull(),
    );
    expect((model as HTMLSelectElement).value).toBe(target === "modelo" ? id(5) : id(4));
    expect(hasUnsavedChanges()).toBe(false);
  },
);

it("blocks parent model and version selectors until the template save has a result", async () => {
  const transport = workspaceFixture();
  const { user, model } = await openWorkspaceGuide();
  await user.click(screen.getByText("Crear nueva versión", { selector: "summary" }));
  const final = screen.getByRole("group", { name: "Crear nueva versión" });
  fireEvent.change(within(final).getByLabelText("Descripción del cambio (mínimo 10 caracteres)"), {
    target: { value: "Guardar guía ficticia" },
  });
  await user.click(within(final).getByRole("button", { name: "Guardar" }));
  await screen.findByText(
    "Guardando la definición. Espera el resultado antes de cambiar de modelo o versión.",
  );
  expect(model.matches(":disabled")).toBe(true);
  const otherVersion = within(screen.getByText("Versión 2").closest("li")!).getByRole("button", {
    name: "Ver / editar",
  });
  expect(otherVersion.matches(":disabled")).toBe(true);
  await user.selectOptions(model, id(5));
  await user.click(otherVersion);
  expect((model as HTMLSelectElement).value).toBe(id(4));
  expect(screen.queryByRole("alertdialog")).toBeNull();
  await act(async () =>
    transport.finishSave(Response.json({ message: "No se recibió el guardado" }, { status: 503 })),
  );
  await screen.findByText("No se recibió el guardado");
  expect(model.matches(":disabled")).toBe(false);
  expect(otherVersion.matches(":disabled")).toBe(false);
  expect(screen.getByDisplayValue("Borrador ficticio aún sin guardar")).toBeDefined();
});
