import { expect, test, type Page, type TestInfo } from "@playwright/test";
import {
  DEMO_COOKIE,
  defaultDemoState,
  encodeDemoState,
} from "../../../apps/private-web/src/server/demo/state";
import { demoGuidedExecutionDefinition } from "../../../apps/private-web/src/server/demo/work-order-fixtures";
import { HIDE_DEV_TOOLS, UI_QUALITY } from "../../visual/review-page";
import { seriousViolations } from "../accessibility/axe";
import { captureExecution, executionOrder } from "./execution-flow";
import { fillGuidedExecution } from "./guided-execution-flow";

const path = "/maintenance/work-orders/10000000-0000-4000-8000-0000000007d3/execute";
async function openGuided(page: Page, baseURL: string) {
  await page.clock.setFixedTime(new Date(UI_QUALITY.demoNow));
  await page.context().addCookies([
    {
      name: DEMO_COOKIE,
      value: encodeDemoState({
        ...defaultDemoState(),
        persona: "technician",
        maintenance: "guided",
      }),
      url: baseURL,
      httpOnly: true,
    },
  ]);
  await page.goto(path);
  await expect(page.locator('main:visible[data-page-ready="true"]')).toBeVisible();
  await page.addStyleTag({ content: HIDE_DEV_TOOLS });
}
async function fits(page: Page) {
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
    .toBe(true);
}
async function actionsStayUsable(page: Page) {
  for (const name of ["Guardar borrador", "Revisar cierre"]) {
    const action = page.getByRole(name === "Guardar borrador" ? "button" : "link", {
      name,
      exact: true,
    });
    await expect(action).toBeInViewport({ ratio: 1 });
    await expect
      .poll(() =>
        action.evaluate((node) => {
          const box = node.getBoundingClientRect();
          const top = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
          return top !== null && node.contains(top);
        }),
      )
      .toBe(true);
  }
}
async function capture(page: Page, info: TestInfo, name: string) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    window.scrollTo(0, 0);
  });
  const file = info.outputPath(`${name}.png`);
  await page.screenshot({ path: file, fullPage: true, animations: "disabled" });
  await info.attach(name, { path: file, contentType: "image/png" });
}

for (const width of [360, 375, 768, 1280, 1440, 1920]) {
  test(`UXD-25 guiado a ${width}: opciones explícitas, excepción, anomalía y evidencia íntegra`, async ({
    page,
    baseURL,
  }, info) => {
    await page.setViewportSize({ width, height: 900 });
    await openGuided(page, baseURL!);
    await expect(page.locator('main:visible input[type="checkbox"]:checked')).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Volver a la orden", exact: true })).toHaveCount(1);
    await expect(page.getByText(/Faltan \d+ pasos/).first()).toBeVisible();
    await fits(page);
    await actionsStayUsable(page);
    await capture(page, info, `uxd25-guiado-vacio-${width}`);
    const chosen = await fillGuidedExecution(page, demoGuidedExecutionDefinition, {
      anomaly: true,
      longText: true,
    });
    // HTTP/file adapters are explicit browser doubles. Actual persistence, authorization,
    // idempotency and the frozen definition are exercised by the PostgreSQL integration suite.
    const submitted = await captureExecution(page, {
      ...executionOrder(),
      definition: demoGuidedExecutionDefinition,
    });
    expect(submitted?.guided).toEqual(chosen.guided);
    expect(submitted?.diagnosis).toBe(chosen.diagnosis);
    expect(submitted?.parts).toEqual([]);
    expect(submitted?.result).toBe("observations");
    expect(submitted?.followup).toContain("incidencia ficticia");
    expect(submitted?.evidence).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: "reading", value: 2, unit: "°C" }),
        expect.objectContaining({
          type: "signature",
          name: "Luz Prado",
          jobTitle: "Encargada",
          confirmed: true,
        }),
        expect.objectContaining({ type: "lot", value: "LOT-26-04" }),
      ]),
    );
    await expect(page.getByRole("button", { name: "Guardar borrador", exact: true })).toBeFocused();
    await fits(page);
    await capture(page, info, `uxd25-guiado-capturado-${width}`);
    expect(await seriousViolations(page)).toEqual([]);
  });
}

test("UXD-25 teclado, protección de borrador y reflow al 200%", async ({ page, baseURL }, info) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await openGuided(page, baseURL!);
  const other = page.getByRole("checkbox", { name: "Otro diagnóstico", exact: true });
  await other.focus();
  await other.press("Space");
  await expect(other).toBeChecked();
  expect(await other.evaluate((el) => getComputedStyle(el).outlineStyle)).not.toBe("none");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("textbox", { name: /^Diagnóstico/ })).toBeFocused();
  await page
    .getByRole("textbox", { name: /^Diagnóstico/ })
    .fill("Detalle ficticio escrito con teclado");
  const back = page.getByRole("link", { name: "Volver a la orden", exact: true });
  await back.focus();
  await back.press("Enter");
  const dialog = page.getByRole("alertdialog", { name: "Tienes cambios sin guardar" });
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("textbox", { name: /^Diagnóstico/ })).toHaveValue(
    "Detalle ficticio escrito con teclado",
  );
  await page.evaluate(() => {
    document.documentElement.style.zoom = "2";
  });
  await fits(page);
  await page
    .getByRole("button", { name: "Guardar borrador", exact: true })
    .scrollIntoViewIfNeeded();
  await expect(
    page.getByRole("button", { name: "Guardar borrador", exact: true }),
  ).toBeInViewport();
  await capture(page, info, "uxd25-zoom-200");
});
