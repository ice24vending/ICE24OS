import { expect, test } from "@playwright/test";
import { stubBranchMap } from "../../visual/branch-map";
import { UI_QUALITY_BASES, useReviewState } from "../../visual/review-page";
import { REVIEW_ROUTES } from "../../visual/ux-review.routes";
import { seriousViolations } from "./axe";

const detail = REVIEW_ROUTES.find((r) => r.id === "sucursales-detalle")!;
for (const width of [320, 375, 768, 1280, 1920]) {
  test(`UXD-37B1 · Sucursales · pin manual a ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await useReviewState(page.context(), detail, detail.states[0]!, UI_QUALITY_BASES.web);
    const early: string[] = [];
    let opened = false;
    page.on("request", (request) => {
      const url = new URL(request.url());
      if (!opened && (url.origin !== UI_QUALITY_BASES.web || url.pathname.includes("maplibre")))
        early.push(url.origin);
    });
    await page.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.origin === UI_QUALITY_BASES.web) return route.continue();
      return route.abort();
    });
    await stubBranchMap(page, true);
    const button = (name: string) => page.getByRole("button", { name, exact: true });
    const audit = async () => {
      expect(await seriousViolations(page)).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      await page.evaluate(() => {
        document.documentElement.style.zoom = "2";
      });
      expect(
        await page.locator(".branch-map").evaluate((el) => el.scrollWidth <= el.clientWidth),
      ).toBe(true);
      expect(await seriousViolations(page)).toEqual([]);
      await page.evaluate(() => {
        document.documentElement.style.zoom = "";
      });
    };
    await page.goto("/branches/new");
    await expect(button("Mostrar mapa")).toBeVisible();
    expect(early).toEqual([]);
    opened = true;
    await button("Mostrar mapa").press("Enter");
    await expect(button("Reintentar")).toBeVisible();
    await audit();
    await stubBranchMap(page);
    await button("Reintentar").press("Enter");
    await expect(button("Colocar pin en el centro")).toBeVisible();
    await audit();
    await page.goto(detail.path);
    await button("Editar").press("Enter");
    await button("Mostrar mapa").press("Enter");
    await button("Colocar pin en el centro").press("Enter");
    const pin = page.locator(".branch-pin");
    await expect(pin).toBeFocused();
    await pin.press("PageDown");
    await pin.press("ArrowRight");
    await expect(page.getByText(/Te moviste 10 metros al este/)).toBeVisible();
    await pin.press("PageUp");
    await pin.press("ArrowUp");
    await audit();
    await button("Usar esta ubicación").press("Enter");
    const latitude = await page.getByLabel("Latitud").inputValue();
    const longitude = await page.getByLabel("Longitud").inputValue();
    await button("Guardar cambios").press("Enter");
    await expect(button("Editar")).toBeVisible();
    await page.reload();
    await expect(page.getByText(`${Number(latitude)}, ${Number(longitude)}`)).toBeVisible();
    await button("Mostrar mapa").press("Enter");
    await expect(pin).toBeVisible();
    await expect(button("Colocar pin en el centro")).toHaveCount(0);
    await audit();
  });
}
