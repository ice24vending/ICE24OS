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
    await main.getByRole("checkbox", { name: "Sólo instaladas" }).check();
    await main.getByRole("button", { name: "Filtrar" }).click();
    await expect(page).toHaveURL(/installed=true/);
    await expect(main.getByText("Cinta de sellado")).toHaveCount(0);
    await expect(main.getByText("Pendiente de revisión")).toHaveCount(0);
    await main.getByRole("link", { name: "OT-000005" }).click();
    await expect(page).toHaveURL(/work-orders\/.*7d4/);
  });
  test(`UXD-36B · lote y folio del componente a ${width} px`, async ({ page }) => {
    await open(page, "machine-record-components-installation", width);
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText(/Lote UV-26-04/)).toBeVisible();
    await dialog.getByRole("link", { name: "OT-000005" }).press("Enter");
    await expect(page).toHaveURL(/work-orders\/.*7d4/);
  });
}
