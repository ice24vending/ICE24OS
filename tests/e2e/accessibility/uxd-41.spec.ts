import { expect, test, type Page } from "@playwright/test";
import { UI_QUALITY, UI_QUALITY_BASES, useReviewState } from "../../visual/review-page";
import { REVIEW_ROUTES } from "../../visual/ux-review.routes";

async function open(page: Page, routeId: string) {
  const route = REVIEW_ROUTES.find((item) => item.id === routeId)!;
  await useReviewState(page.context(), route, route.states[0]!, UI_QUALITY_BASES.web);
  await page.goto(route.path);
  await expect(page.locator("main:visible")).toHaveAttribute("data-page-ready", "true");
  await page.evaluate(() => document.fonts.ready);
}

for (const width of [320, 360, 390]) {
  test.describe(`UXD-41 · tarjetas a ${width} px`, () => {
    test.use({ viewport: { width, height: 844 } });
    test.beforeEach(async ({ page }) => {
      await page.clock.setFixedTime(new Date(UI_QUALITY.demoNow));
    });
    for (const [route, column] of [
      ["maquinas", "tickets"],
      ["sucursales", "fuera-de-servicio"],
    ] as const) {
      test(`${route} · ordenar con teclado en las dos vistas`, async ({ page }) => {
        await open(page, route);
        await expect(page.locator(".ids-table__head")).toBeHidden();
        const order = page.getByRole("combobox", { name: "Ordenar por" });
        await expect(order).toHaveCount(1);
        await order.press("End");
        await order.press("Tab");
        const direction = page.getByRole("button", { name: /^Orden ascendente/ });
        await expect(direction).toBeFocused();
        await direction.press("Enter");
        await expect(order).toHaveValue(column);
        await expect(page).toHaveURL(
          (url) =>
            url.searchParams.get("orden") === column &&
            url.searchParams.get("direccion") === "desc",
        );
        const descending = page.getByRole("button", { name: /^Orden descendente/ });
        await expect(descending).toBeFocused();
        await page.getByRole("radio", { name: "Tabla", exact: true }).press("ArrowRight");
        await expect(page.getByRole("article").first()).toBeVisible();
        await page.reload();
        await expect(order).toHaveValue(column);
        await expect(descending).toBeVisible();
        await expect(page.locator(".ids-card-sort")).toHaveCount(1);
        const size = await page.locator(".ids-card-sort").boundingBox();
        expect(size!.height).toBeLessThanOrEqual(80);
        expect(size!.x + size!.width).toBeLessThanOrEqual(width);
      });
    }
    test("la fecha, el enlace y el aviso ocupan sólo sus renglones", async ({ page }) => {
      await open(page, "maintenance-overdue");
      const due = page.locator(".maintenance-due").first();
      const date = (await due.locator("time").boundingBox())!;
      const link = due.getByRole("link", { name: /Ver frecuencia/ });
      const box = (await link.boundingBox())!;
      expect(box.y - date.y - date.height).toBeLessThanOrEqual(8);
      expect(box.height).toBe(44);
      expect((await due.locator("xpath=ancestor::td").boundingBox())!.height).toBeLessThanOrEqual(
        date.height + box.height + 8,
      );
      await open(page, "work-orders-followup-list");
      const warning = page
        .locator(".work-order-deadline [data-family=due]")
        .filter({ hasText: "Fecha límite superada" })
        .first();
      await expect(warning).toBeVisible();
      const tag = (await warning.boundingBox())!;
      expect(tag.height).toBeLessThanOrEqual(60);
      const summary = warning.locator("..").locator("summary");
      const before = (await summary.boundingBox())!;
      expect(tag.y - before.y - before.height).toBeLessThanOrEqual(8);
      await summary.press("Enter");
      await expect(summary.locator("..")).toHaveAttribute("open", "");
      await expect(warning).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      );
    });
  });
}
