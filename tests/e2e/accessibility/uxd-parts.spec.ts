import { expect, test, type Page } from "@playwright/test";
import {
  UI_QUALITY,
  UI_QUALITY_BASES,
  openReviewState,
  useReviewState,
} from "../../visual/review-page";
import { REVIEW_ROUTES } from "../../visual/ux-review.routes";
import { seriousViolations } from "./axe";

async function open(page: Page, id: string, width: number) {
  const route = REVIEW_ROUTES.find((item) => item.id === id)!;
  await page.setViewportSize({ width, height: 900 });
  await page.clock.setFixedTime(new Date(UI_QUALITY.demoNow));
  await useReviewState(page.context(), route, route.states[0]!, UI_QUALITY_BASES.web);
  await openReviewState(page, route, route.states[0]!, UI_QUALITY_BASES);
  expect(await seriousViolations(page)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}
for (const width of [375, 1280]) {
  test(`UXD-36B · consulta y filtros de insumos a ${width} px`, async ({ page }) => {
    await open(page, "maintenance-parts", width);
    const main = page.getByRole("main");
    await expect(main.getByText("Cinta de sellado")).toBeVisible();
    await expect(main.getByText("Pendiente de revisión").first()).toBeVisible();
    if (width < 768) await main.getByRole("button", { name: "Filtros", exact: true }).click();
    const search = main.getByRole("searchbox", { name: "Buscar" });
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
