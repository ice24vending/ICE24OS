// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ConflictComparison, SynchronizationCenter } from "./synchronization-center";
import { conflictFixture } from "../../server/demo/conflict-fixture";
import { demoWorkOrders } from "../../server/demo/work-orders";
import { DemoRequest } from "../../server/demo/api";
import { defaultDemoState } from "../../server/demo/state";
import { conflictExecution, conflictFields, type ConflictResolution } from "@ice24/contracts";

afterEach(cleanup);

it("confirms the reviewed version even when the server refreshes while the dialog is open", async () => {
  const conflict = conflictFixture(
    demoWorkOrders(new DemoRequest(defaultDemoState(), Date.now()))[0]!,
  );
  const onResolve = vi.fn(async () => undefined);
  const { rerender } = render(
    <ConflictComparison conflict={conflict} canResolve onResolve={onResolve} />,
  );
  fireEvent.change(screen.getByRole("combobox", { name: "Resolución" }), {
    target: { value: "local" },
  });
  fireEvent.change(screen.getByLabelText("Motivo"), {
    target: { value: "Evidencia revisada con el técnico" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Revisar resolución" }));
  rerender(
    <ConflictComparison
      conflict={{
        ...conflict,
        current: {
          order: { ...conflict.server.order, rowVersion: conflict.server.order.rowVersion + 1 },
          execution: conflict.server.execution,
        },
      }}
      canResolve
      onResolve={onResolve}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Confirmar resolución" }));
  await waitFor(() =>
    expect(onResolve).toHaveBeenCalledWith(
      {
        strategy: "local",
        reason: "Evidencia revisada con el técnico",
        confirmed: true,
      },
      conflict.server.order.rowVersion,
    ),
  );
});

it("renders the offline local queue read-only without requesting server conflicts", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  render(
    <SynchronizationCenter
      owner={{
        accountId: "10000000-0000-4000-8000-000000000001",
        userId: "10000000-0000-4000-8000-000000000002",
      }}
      contextId="offline"
      csrfToken=""
      canExecute={false}
      localOnly
    />,
  );
  await screen.findByText(/Solo consulta de la cola local/);
  expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  expect((screen.getByRole("button", { name: "Sincronizar" }) as HTMLButtonElement).disabled).toBe(
    true,
  );
  expect(fetch).not.toHaveBeenCalled();
  cleanup();
  vi.unstubAllGlobals();
});

it("shows frozen guided labels and keeps text and answers together in an explicit combined resolution", async () => {
  const conflict = conflictFixture(
    demoWorkOrders(new DemoRequest(defaultDemoState(), Date.now()))[0]!,
  );
  conflict.server.order.definition.executionGuide = {
    version: 1,
    diagnosis: [{ code: "CHECK", label: "Diagnóstico ficticio de la versión descargada" }],
    activitiesPerformed: [],
    tests: [],
    recommendation: [],
    allowNoRecommendation: true,
  };
  conflict.local.execution = {
    ...conflict.local.execution,
    diagnosis: "Explicación particular del técnico",
    guided: { version: 1, diagnosis: ["CHECK", "__other__"], recommendation: ["__none__"] },
  };
  const onResolve = vi.fn(async (_value: ConflictResolution) => undefined);
  render(<ConflictComparison conflict={conflict} canResolve onResolve={onResolve} />);
  expect(
    screen.getAllByText(/Diagnóstico ficticio de la versión descargada.*Explicación particular/),
  ).toHaveLength(4);
  expect(screen.getAllByText(/Sin recomendaciones adicionales/)).toHaveLength(4);
  expect((screen.getByRole("combobox", { name: "Resolución" }) as HTMLSelectElement).value).toBe(
    "",
  );
  fireEvent.change(screen.getByRole("combobox", { name: "Resolución" }), {
    target: { value: "combine" },
  });
  const inputs = screen
    .getAllByRole("combobox")
    .filter((input) => input !== screen.getByRole("combobox", { name: "Resolución" }));
  expect(inputs).toHaveLength(conflictFields.length);
  for (const input of inputs) {
    expect((input as HTMLSelectElement).value).toBe("");
    fireEvent.change(input, { target: { value: "local" } });
  }
  fireEvent.change(screen.getByRole("combobox", { name: "Pruebas" }), {
    target: { value: "server" },
  });
  fireEvent.change(screen.getByLabelText("Motivo"), {
    target: { value: "Verificación conjunta de datos ficticios" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Revisar resolución" }));
  fireEvent.click(screen.getByRole("button", { name: "Confirmar resolución" }));
  await waitFor(() => expect(onResolve).toHaveBeenCalledTimes(1));
  const merged = conflictExecution(conflict, onResolve.mock.calls[0]![0]);
  expect(merged.diagnosis).toBe(conflict.local.execution.diagnosis);
  expect(merged.guided?.diagnosis).toEqual(["CHECK", "__other__"]);
  expect(merged.guided?.recommendation).toEqual(["__none__"]);
  expect(merged.guided?.tests).toBeUndefined();
  expect(merged.tests).toBe(conflict.server.execution?.tests);
});
