import { expect, test, type Page } from "@playwright/test";
import {
  UI_QUALITY,
  UI_QUALITY_BASES,
  openReviewState,
  useReviewState,
} from "../../visual/review-page";
import { REVIEW_ROUTES } from "../../visual/ux-review.routes";
import { seriousViolations } from "./axe";

async function open(page: Page, id: string, width: number, stateId?: string) {
  const route = REVIEW_ROUTES.find((item) => item.id === id)!;
  const state = stateId ? route.states.find((item) => item.id === stateId)! : route.states[0]!;
  await page.setViewportSize({ width, height: 900 });
  await page.clock.setFixedTime(new Date(UI_QUALITY.demoNow));
  await useReviewState(page.context(), route, state, UI_QUALITY_BASES.web);
  await openReviewState(page, route, state, UI_QUALITY_BASES);
  expect(await seriousViolations(page)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}
for (const width of [375, 1280]) {
  for (const state of ["solo-lectura", "tecnico"]) {
    test(`UXD-36B · fondo de campos de ejecución en ${state} a ${width} px`, async ({ page }) => {
      await open(page, "ui-wo-02", width, state);
      const enabled = state === "tecnico";
      const diagnosis = page.getByRole("textbox", { name: /^Diagnóstico/ });
      await expect(diagnosis).toBeEnabled({ enabled });
      const background = await diagnosis.evaluate(
        (field) => getComputedStyle(field).backgroundColor,
      );
      for (const label of [
        "Temperatura de salida",
        "Lote del filtro",
        "Nombre de quien recibe",
        "Puesto de quien recibe",
      ]) {
        const field = page.getByLabel(label);
        await expect(field).toBeEnabled({ enabled });
        await expect(field).toHaveCSS("background-color", background);
      }
    });
  }
  test(`UXD-36B · consulta y filtros de insumos a ${width} px`, async ({ page }) => {
    await open(page, "maintenance-parts", width);
    const main = page.getByRole("main");
    await expect(main.getByText("Cinta de sellado")).toBeVisible();
    await expect(main.getByText("Pendiente de revisión").first()).toBeVisible();
    if (width < 768) await main.getByRole("button", { name: "Filtros", exact: true }).click();
    const search = main.getByRole("searchbox", { name: "Buscar" });
    if (width >= 1280) {
      const machine = main.getByRole("combobox", { name: "Máquina", exact: true });
      await expect(machine).toBeVisible();
      expect((await machine.boundingBox())!.y).toBe((await search.boundingBox())!.y);
    }
    await search.fill("ot-000005");
    await expect(page).toHaveURL(/q=ot-000005/);
    await expect(search).toBeFocused();
    await expect(main.getByText("Cinta de sellado")).toBeVisible();
    await main.getByRole("checkbox", { name: "Sólo instaladas" }).check();
    await expect(page).toHaveURL(/installed=true/);
    await expect(main.getByText("Cinta de sellado")).toHaveCount(0);
    await expect(main.getByText("Pendiente de revisión")).toHaveCount(0);
    await page.reload();
    await main.getByRole("button", { name: "Quitar Buscar: ot-000005" }).click();
    await expect(page).not.toHaveURL(/q=/);
    await expect(page).toHaveURL(/installed=true/);
    await main.getByRole("link", { name: "OT-000005" }).click();
    await expect(page).toHaveURL(/work-orders\/.*7d4/);
  });
  test(`UXD-36B · refacciones en la ejecución a ${width} px`, async ({ page }) => {
    await open(page, "ui-wo-installed-part", width);
    const first = page.getByRole("region", { name: "Refacción 1" });
    const component = first.getByRole("combobox", { name: "Componente del catálogo" });
    const installed = first.getByRole("checkbox", { name: "Se instaló en el equipo" });
    await expect(component.locator('optgroup[label="Ya está en esta máquina"]')).toContainText(
      "COMPRESOR",
    );
    await expect(component.locator('optgroup[label="Otros compatibles"]')).toContainText(
      "FILTRO_AGUA",
    );
    await expect(component.locator("option").filter({ hasText: "CONDENSADOR" })).toHaveCount(0);
    await expect(installed).toBeChecked();
    await expect(first.getByLabel("Código", { exact: true })).toHaveValue("FILTRO_AGUA");
    await expect(first.getByLabel("Nombre", { exact: true })).toHaveValue("Filtro de agua");
    await expect(first.getByLabel("Nombre", { exact: true })).not.toBeEditable();
    await component.selectOption({ label: "Otra pieza (no está en el catálogo)" });
    await expect(installed).not.toBeChecked();
    await expect(installed).toBeDisabled();
    await expect(first.getByLabel("Código", { exact: true })).toHaveValue("");
    await expect(first.getByLabel("Nombre", { exact: true })).toBeEditable();
    const add = page.getByRole("button", { name: "Agregar refacción" });
    await add.click();
    const second = page.getByRole("region", { name: "Refacción 2" });
    await expect(second.getByRole("combobox")).toBeFocused();
    await second.getByRole("button", { name: "Quitar refacción 2" }).click();
    await expect(add).toBeFocused();
  });
  test(`UXD-36B · lote y folio del componente a ${width} px`, async ({ page }) => {
    await open(page, "machine-record-components-installation", width);
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText(/Lote UV-26-04/)).toBeVisible();
    await dialog.getByRole("link", { name: "OT-000005" }).press("Enter");
    await expect(page).toHaveURL(/work-orders\/.*7d4/);
  });
}

test("UXD-36B · la franja demo deja visibles el logo y el final del menú al bajar", async ({
  page,
}) => {
  await open(page, "ui-wo-01", 1280);
  await page.setViewportSize({ width: 1280, height: 510 });
  const sidebar = page
    .getByRole("complementary")
    .filter({ has: page.getByRole("navigation", { name: "Navegación principal" }) });
  const logo = sidebar.getByRole("img", { name: "ICE24 OS" });
  const banner = page.getByText("DEMO — datos ficticios", { exact: true });
  for (const collapsed of [false, true]) {
    if (collapsed) await page.getByRole("button", { name: "Contraer menú" }).click();
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(100);
    await expect(logo).toBeInViewport({ ratio: 1 });
    const strip = await banner.boundingBox();
    expect((await logo.boundingBox())!.y).toBeGreaterThanOrEqual(strip!.y + strip!.height);
    const nav = sidebar.getByRole("navigation", { name: "Navegación principal" });
    const last = nav.locator("a:visible, button:visible").last();
    await last.scrollIntoViewIfNeeded();
    await expect(last).toBeInViewport({ ratio: 1 });
    await last.click({ trial: true });
  }
  await page.getByRole("button", { name: "Expandir menú" }).click();
  await expect(logo).toBeInViewport({ ratio: 1 });
});

for (const [route, folio] of [
  ["tickets-list", "TKT-000001"],
  ["ui-wo-01", "OT-000004"],
] as const) {
  test(`UXD-36B · búsqueda de ${folio} en la demo`, async ({ page }) => {
    await open(page, route, 1280);
    const main = page.getByRole("main");
    if (route === "ui-wo-01")
      await main.getByRole("combobox", { name: "Alcance de órdenes" }).selectOption("assigned");
    const search = main.getByRole("searchbox", { name: "Buscar por folio" });
    await search.fill(folio.toLowerCase());
    await expect(page).toHaveURL(new RegExp("folio=" + folio.toLowerCase()));
    await expect(main.getByRole("link", { name: new RegExp(folio) }).first()).toBeVisible();
    await expect(main.getByRole("link", { name: /000002/ })).toHaveCount(0);
    await search.fill("%_");
    await expect(page).toHaveURL(/folio=%25_/);
    await expect(main.getByRole("link", { name: new RegExp(folio) })).toHaveCount(0);
  });
}
