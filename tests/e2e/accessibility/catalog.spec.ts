import { expect, test, type Page } from "@playwright/test";
import {
  defaultDemoState,
  encodeDemoState,
  DEMO_COOKIE,
  type DemoState,
} from "../../../apps/private-web/src/server/demo/state";
import { DEMO_ACCOUNTS, DEMO_MODELS } from "../../../apps/private-web/src/server/demo/fixtures";
import { UI_QUALITY, UI_QUALITY_BASES, HIDE_DEV_TOOLS } from "../../visual/review-page";
import { seriousViolations } from "./axe";

async function persona(page: Page, state: DemoState) {
  await page.context().addCookies([
    {
      name: DEMO_COOKIE,
      value: encodeDemoState(state),
      url: UI_QUALITY_BASES.web,
      httpOnly: true,
    },
  ]);
}
async function checkLayout(page: Page) {
  expect(await seriousViolations(page)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
    true,
  );
}

for (const width of [360, 375, 768, 1280, 1440, 1920])
  test(`UXD-27 · captura y recorrido completo · ${width}`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.clock.setFixedTime(new Date(UI_QUALITY.demoNow));
    await page.emulateMedia({ reducedMotion: "reduce" });
    const state = defaultDemoState();
    await persona(page, state);
    await page.goto("/account");
    await expect(page.locator('[data-page-ready="true"]')).toBeVisible();
    await page.getByRole("button", { name: "Componentes y frecuencias", exact: true }).click();
    const table = page.getByRole("table", { name: "Catálogo de componentes y refacciones" });
    await expect(table.getByText("Compresor", { exact: true })).toBeVisible();
    await page.addStyleTag({ content: HIDE_DEV_TOOLS });
    await checkLayout(page);
    await info.attach(`catalogo-${width}`, {
      body: await page.screenshot({ fullPage: true }),
      contentType: "image/png",
    });
    const create = page.getByRole("button", { name: "Crear componente propio", exact: true });
    await create.click();
    let dialog = page.getByRole("dialog", { name: "Crear componente", exact: true });
    await expect(dialog).toBeVisible();
    await dialog.getByLabel("Código", { exact: true }).fill(`FICTICIO_${width}`);
    const name = `Refacción ficticia ${width} para sistema de filtración y mantenimiento del equipo`;
    await dialog.getByLabel("Nombre", { exact: true }).fill(name);
    await dialog
      .getByLabel("Descripción (opcional)", { exact: true })
      .fill(
        "Descripción ficticia para validar texto largo y captura sin número de parte ni proveedor. ".repeat(
          6,
        ),
      );
    await dialog.getByLabel("Ícono", { exact: true }).selectOption("filter");
    await dialog.getByRole("checkbox", { name: "Disponible como refacción" }).check();
    await dialog.locator(`input[name="compatibleModelIds"][value="${DEMO_MODELS[0].id}"]`).check();
    await checkLayout(page);
    await info.attach(`captura-refaccion-${width}`, {
      body: await page.screenshot(),
      contentType: "image/png",
    });
    await dialog.getByRole("button", { name: "Guardar cambios" }).scrollIntoViewIfNeeded();
    await info.attach(`captura-refaccion-final-${width}`, {
      body: await page.screenshot(),
      contentType: "image/png",
    });
    await dialog.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(table.getByText(name, { exact: true })).toBeVisible();
    await table.getByRole("button", { name: `Ver ${name}`, exact: true }).click();
    dialog = page.getByRole("dialog", { name, exact: true });
    await expect(dialog.getByText("Sin registrar", { exact: true })).toHaveCount(2);
    await dialog.getByRole("button", { name: "Editar componente", exact: true }).click();
    dialog = page.getByRole("dialog", { name: "Editar componente", exact: true });
    await dialog.getByLabel("Número de parte (opcional)").fill("DEMO-27");
    await dialog.getByLabel("Proveedor (opcional)").fill("Proveedor ficticio");
    await page.keyboard.press("Escape");
    await page
      .getByRole("dialog", { name: "Descartar cambios", exact: true })
      .getByRole("button", { name: "Seguir editando" })
      .click();
    await expect(dialog.getByLabel("Número de parte (opcional)")).toHaveValue("DEMO-27");
    await dialog.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(dialog).toHaveCount(0);
    await table.getByRole("button", { name: `Ver ${name}`, exact: true }).click();
    dialog = page.getByRole("dialog", { name, exact: true });
    await expect(dialog.getByText("DEMO-27", { exact: true })).toBeVisible();
    await dialog.getByRole("button", { name: "Retirar componente", exact: true }).click();
    dialog = page.getByRole("dialog", { name: `Retirar ${name}`, exact: true });
    await dialog.getByLabel("Motivo del retiro").fill("Fin de la prueba del catálogo ficticio");
    await dialog.getByRole("checkbox").check();
    await dialog.getByRole("button", { name: "Confirmar retiro" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(table.getByRole("row").filter({ hasText: name })).toContainText("Retirado");
    // Same session, different account: the private component must disappear.
    await persona(page, { ...state, account: "bajio" });
    await page.reload();
    await expect(page.locator('[data-page-ready="true"]')).toBeVisible();
    await page.getByRole("button", { name: "Componentes y frecuencias", exact: true }).click();
    await expect(table.getByText("Compresor", { exact: true })).toBeVisible();
    await expect(table.getByText(name, { exact: true })).toHaveCount(0);
    await table.getByRole("button", { name: "Ver Compresor", exact: true }).click();
    dialog = page.getByRole("dialog", { name: "Compresor", exact: true });
    await expect(
      dialog.getByRole("button", { name: "Editar componente", exact: true }),
    ).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(table.getByRole("button", { name: "Ver Compresor", exact: true })).toBeFocused();
    if (width === 1280) {
      await page.setViewportSize({ width: 640, height: 500 });
      await page.evaluate(() => {
        document.documentElement.style.fontSize = "200%";
      });
      await checkLayout(page);
      await info.attach("zoom-texto-200", {
        body: await page.screenshot({ fullPage: true }),
        contentType: "image/png",
      });
    }
    await persona(page, state);
    await page.setViewportSize({ width, height: 1000 });
    await page.goto(`/machines/${DEMO_ACCOUNTS.polar.machines[0]!.id}`);
    await expect(page.locator('[data-page-ready="true"]')).toBeVisible();
    await page.getByRole("tab", { name: "Componentes", exact: true }).click();
    const components = page.getByRole("table", { name: "Componentes de la máquina" });
    const sources = components.locator('td[data-label="Procedencia"]');
    await expect(sources).toHaveText([/ICE24.*Fábrica/, /ICE24.*Opcional/, "Propio"]);
    await expect(components.locator('td[data-label="Ícono"]')).toHaveText([
      "Compresor",
      "Lámpara",
      "Lámpara",
    ]);
    expect(
      await components.evaluate(
        (el) => el.parentElement!.scrollWidth <= el.parentElement!.clientWidth,
      ),
    ).toBe(true);
    await checkLayout(page);
    await page.addStyleTag({ content: HIDE_DEV_TOOLS });
    await info.attach(`ficha-componentes-${width}`, {
      body: await page.screenshot({ fullPage: true }),
      contentType: "image/png",
    });
    const detail = components.getByRole("button", {
      name: "Ver detalle de Lámpara UV",
      exact: true,
    });
    await detail.click();
    dialog = page.getByRole("dialog", { name: "Lámpara UV", exact: true });
    await expect(dialog.getByRole("listitem")).toHaveCount(2);
    await expect(dialog).toContainText("Módulo opcional pendiente de revisión");
    await checkLayout(page);
    await page.keyboard.press("Escape");
    await expect(detail).toBeFocused();
  });

test("UXD-27 · ICE24 edita el oficial y el Dueño lo consulta", async ({ page }) => {
  const state = { ...defaultDemoState(), persona: "platform" as const };
  await persona(page, state);
  await page.goto("/ice24");
  await expect(page.locator('[data-page-ready="true"]')).toBeVisible();
  const table = page.getByRole("table", { name: "Catálogo de componentes y refacciones" });
  await table.getByRole("button", { name: "Ver Compresor", exact: true }).click();
  await page
    .getByRole("dialog", { name: "Compresor", exact: true })
    .getByRole("button", { name: "Editar componente", exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: "Editar componente", exact: true });
  await dialog
    .getByLabel("Descripción (opcional)")
    .fill("Descripción oficial ficticia actualizada por ICE24");
  await dialog.getByLabel("Ícono", { exact: true }).selectOption("pump");
  await dialog.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(dialog).toHaveCount(0);
  await persona(page, { ...state, persona: "owner" });
  await page.goto("/account");
  await expect(page.locator('[data-page-ready="true"]')).toBeVisible();
  await page.getByRole("button", { name: "Componentes y frecuencias", exact: true }).click();
  // UXD-29: the row shows icon and name; the description lives in the detail.
  await table.getByRole("button", { name: "Ver Compresor", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Compresor", exact: true })).toContainText(
    "Descripción oficial ficticia actualizada por ICE24",
  );
});
