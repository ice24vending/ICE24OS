import { expect, test, type Page } from "@playwright/test";
import { UI_QUALITY, UI_QUALITY_BASES, useReviewState } from "../../visual/review-page";
import { REVIEW_ROUTES } from "../../visual/ux-review.routes";
import { DEMO_ACCOUNTS } from "../../../apps/private-web/src/server/demo/fixtures";
import { seriousViolations } from "./axe";

const route = REVIEW_ROUTES.find((item) => item.id === "resumen")!;
const branch = DEMO_ACCOUNTS.polar.branches[0]!;
const machine = DEMO_ACCOUNTS.polar.machines[0]!;
async function open(page: Page, path: string) {
  await page.clock.setFixedTime(new Date(UI_QUALITY.demoNow));
  await useReviewState(
    page.context(),
    route,
    { id: "normal", label: "Dueño" },
    UI_QUALITY_BASES.web,
  );
  await page.goto(path);
  await ready(page);
}
const ready = (page: Page) =>
  expect(page.locator("#main-content:visible")).toHaveAttribute("data-page-ready", "true");

test.describe("UXD-22 · Resumen, Sucursales y Máquinas", () => {
  for (const width of [360, 768, 1280, 1920])
    test(`Resumen → máquina → cifra exacta y regreso a ${width}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await open(page, "/summary");
      const urgent = page.getByRole("region", { name: "Urgentes", exact: true });
      const link = urgent.getByRole("link", { name: `Ver máquina ${machine.name}`, exact: true });
      await link.click();
      await expect(page.getByRole("heading", { level: 1, name: machine.name })).toBeVisible();
      await ready(page);
      await expect(page.getByRole("tab", { name: "Frecuencias y alertas" })).toHaveAttribute(
        "aria-selected",
        "true",
      );
      expect(await seriousViolations(page)).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      await page.getByRole("link", { name: "Volver a Resumen", exact: true }).click();
      await expect(link).toBeFocused();
      await link.click();
      await page.getByRole("link", { name: /^Actividades vencidas 3/ }).click();
      await expect(page).toHaveURL(/due=overdue/);
      await expect(
        page.getByRole("table", { name: /^Actividades de mantenimiento/ }).locator("tbody tr"),
      ).toHaveCount(3);
      expect(await seriousViolations(page)).toEqual([]);
    });
  test("Sucursal → máquina conserva la lista de origen en ambos regresos", async ({ page }) => {
    await open(page, "/branches?q=Centro&vista=bloques");
    await page.getByRole("link", { name: `Ver sucursal ${branch.name}`, exact: true }).click();
    const row = page
      .getByRole("table", { name: "Máquinas de la sucursal" })
      .getByRole("link", { name: `Ver máquina ${machine.name}`, exact: true });
    await row.click();
    await page.getByRole("link", { name: "Volver a la sucursal", exact: true }).click();
    await expect(row).toBeFocused();
    await page.getByRole("link", { name: "Volver a Sucursales", exact: true }).click();
    await expect(page).toHaveURL(/q=Centro.*vista=bloques/);
  });
});
