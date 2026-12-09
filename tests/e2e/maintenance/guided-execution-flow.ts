import { expect, type Page } from "@playwright/test";
import type { WorkOrder } from "../../../packages/contracts/src/private/maintenance/work-orders";

/** Choices come from the frozen job definition, never from a newly published template. */
export async function fillGuidedExecution(
  page: Page,
  definition: WorkOrder["definition"],
  options: { anomaly?: boolean; longText?: boolean } = {},
) {
  const guide = definition.executionGuide;
  if (!guide) throw new Error("This browser fixture requires an explicit execution guide.");
  await page.getByRole("checkbox", { name: "Otro diagnóstico", exact: true }).check();
  const diagnosis = options.longText
    ? "Condición particular ficticia observada durante la inspección de campo. ".repeat(24)
    : "Condición particular ficticia observada en campo";
  await page.getByRole("textbox", { name: /^Diagnóstico/ }).fill(diagnosis);
  const activity = guide.activitiesPerformed[0]!;
  await page.getByRole("checkbox", { name: activity.label, exact: true }).check();
  const check = options.anomaly
    ? guide.tests.find((item) => item.anomaly)
    : guide.tests.find((item) => !item.anomaly);
  if (!check) throw new Error("Missing explicit fictional test option for this fixture.");
  await page.getByRole("checkbox", { name: check.label, exact: false }).check();
  if (options.anomaly) {
    await page
      .getByRole("textbox", { name: /^Pruebas realizadas/ })
      .fill("Anomalía ficticia observada en la comprobación; requiere seguimiento");
    await page
      .getByRole("combobox", { name: "Resultado", exact: true })
      .selectOption("observations");
    await page
      .getByRole("textbox", { name: /^Seguimiento/ })
      .fill("Verificar la incidencia ficticia antes de darla por resuelta");
    await page.getByRole("checkbox", { name: "Recomendación particular", exact: true }).check();
    await page
      .getByRole("textbox", { name: /^Recomendación/ })
      .fill("Programar una inspección de seguimiento de demostración");
  } else {
    await page
      .getByRole("checkbox", { name: "Sin recomendaciones adicionales", exact: true })
      .check();
  }
  return {
    diagnosis,
    activity,
    check,
    guided: {
      version: 1,
      diagnosis: ["__other__"],
      activitiesPerformed: [activity.code],
      tests: [check.code],
      recommendation: [options.anomaly ? "__other__" : "__none__"],
    },
  };
}

export async function expectGuidedExecutionRetained(
  page: Page,
  captured: Awaited<ReturnType<typeof fillGuidedExecution>>,
) {
  await expect(page.getByRole("checkbox", { name: "Otro diagnóstico", exact: true })).toBeChecked();
  await expect(page.getByRole("textbox", { name: /^Diagnóstico/ })).toHaveValue(captured.diagnosis);
  await expect(
    page.getByRole("checkbox", { name: captured.activity.label, exact: true }),
  ).toBeChecked();
  await expect(
    page.getByRole("checkbox", { name: captured.check.label, exact: false }),
  ).toBeChecked();
}
