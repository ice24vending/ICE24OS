import { expect, test } from "@playwright/test";
import { stubBranchMap } from "../../visual/branch-map";
import { UI_QUALITY_BASES, useReviewState } from "../../visual/review-page";
import { REVIEW_ROUTES } from "../../visual/ux-review.routes";
import { seriousViolations } from "./axe";

const detail = REVIEW_ROUTES.find((r) => r.id === "sucursales-detalle")!;
for (const width of [320, 375, 768, 1280, 1920, 667]) {
  test.describe(`Ventana de ${width} px`, () => {
    const landscape = width === 667;
    test.use({ hasTouch: landscape });
    test(`UXD-37B1 · Sucursales · pin manual a ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: landscape ? 375 : 900 });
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
      const dialog = page.getByRole("dialog", { name: "Mapa de la sucursal" });
      const expand = button("Ampliar mapa");
      const pin = page.locator(".branch-pin");
      const expandMap = async () => {
        await expect(
          page.getByText(
            landscape
              ? "Usa dos dedos para mover el mapa y acercarlo."
              : "Acerca o aleja con Ctrl y la rueda, o con dos dedos.",
          ),
        ).toBeVisible();
        await expand.press("Enter");
        await expect(dialog).toBeVisible();
        await expect(
          dialog.getByText(
            landscape
              ? "Arrastra con un dedo para mover el mapa y usa dos para acercarlo."
              : "Acerca o aleja con la rueda, el trackpad o dos dedos.",
          ),
        ).toBeVisible();
        await expect(dialog.locator("canvas")).toHaveCount(1);
        await expect(dialog.locator(".branch-map-credit")).toBeInViewport({ ratio: 1 });
        await expect(dialog).toHaveCSS("width", `${width}px`);
      };
      const audit = async () => {
        expect(await seriousViolations(page)).toEqual([]);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
          true,
        );
        await page.evaluate(() => {
          document.documentElement.style.zoom = "2";
        });
        expect(
          await page
            .locator(".branch-map, .branch-map-dialog, .branch-map-tools")
            .evaluateAll((els) => els.every((el) => el.scrollWidth <= el.clientWidth)),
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
      await expandMap();
      await audit();
      await button("Colocar pin en el centro").press("Enter");
      await button("Cancelar pin").press("Enter");
      await page.keyboard.press("Escape");
      await expect(expand).toBeFocused();
      await page.goto(detail.path);
      await button("Editar").press("Enter");
      await button("Mostrar mapa").press("Enter");
      await button("Colocar pin en el centro").press("Enter");
      await expect(pin).toBeFocused();
      await pin.press("PageDown");
      await pin.press("ArrowRight");
      await expect(page.getByText(/Te moviste 10 metros al este/)).toBeVisible();
      await pin.press("PageUp");
      await pin.press("ArrowUp");
      await audit();
      await expandMap();
      await pin.press("ArrowLeft");
      await expect(dialog.getByText(/Te moviste 100 metros al oeste/)).toBeVisible();
      await audit();
      await button("Usar esta ubicación").press("Enter");
      await expect(dialog).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(expand).toBeFocused();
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
      await expandMap();
      await expect(dialog.locator(".branch-pin")).toBeInViewport();
      await expect(button("Colocar pin en el centro")).toHaveCount(0);
      await audit();
      await button("Cerrar").press("Enter");
      await expect(expand).toBeFocused();
    });
  });
}

test("UXD-37B1 · Sucursales · rueda hacia el cursor y cámara al cerrar", async ({ page }) => {
  await useReviewState(page.context(), detail, detail.states[0]!, UI_QUALITY_BASES.web);
  await stubBranchMap(page);
  await page.goto(detail.path);
  await page.getByRole("button", { name: "Mostrar mapa" }).click();
  const expand = page.getByRole("button", { name: "Ampliar mapa" });
  await expect(expand).toBeVisible();
  const view = page.locator(".branch-map-view");
  const offset = () =>
    view.evaluate((el) => {
      const pin = el.querySelector(".branch-pin")!.getBoundingClientRect();
      const map = el.getBoundingClientRect();
      return pin.left + pin.width / 2 - map.left - map.width / 2;
    });
  const aim = async () => {
    await view.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
    const box = (await view.boundingBox())!;
    await page.mouse.move(box.x + box.width * 0.72, box.y + box.height / 2);
  };
  await aim();
  const top = await page.evaluate(() => scrollY);
  await page.mouse.wheel(0, -100);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeLessThan(top);
  expect(Math.abs(await offset())).toBeLessThan(1);
  await aim();
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, -100);
  await page.keyboard.up("Control");
  await expect.poll(offset).toBeLessThan(-5);
  await expect(view.locator(".maplibregl-cooperative-gesture-screen")).not.toHaveClass(
    /maplibregl-show/,
  );
  await expand.press("Enter");
  await aim();
  const start = await offset();
  await page.mouse.wheel(0, 100);
  await expect.poll(offset).toBeGreaterThan(start + 5);
  await expect
    .poll(async () => {
      const x = await offset();
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      );
      return Math.abs(x - (await offset()));
    })
    .toBe(0);
  const end = await offset();
  await page.keyboard.press("Escape");
  await expect(expand).toBeFocused();
  await expect.poll(async () => Math.abs((await offset()) - end)).toBeLessThan(1);
});
