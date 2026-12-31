import { expect, test, type Page } from "@playwright/test";
import { UI_QUALITY, UI_QUALITY_BASES, useReviewState } from "../../visual/review-page";
import { REVIEW_ROUTES, type ReviewState } from "../../visual/ux-review.routes";
import { seriousViolations } from "./axe";

const route = REVIEW_ROUTES.find((item) => item.id === "sanitario-bitacora")!;
const main = (page: Page) => page.locator('#main-content:visible[data-page-ready="true"]');
const sections = [
  ["bitacora", "Bitácora sanitaria", /Ver registro Sanitización del depósito/],
  ["analisis", "Análisis de agua y hielo", /Ver registro Agua envasada/],
  ["verificaciones", "Verificaciones y acciones", /Ver registro Etiqueta de lote/],
] as const;
async function open(page: Page, path = route.path, demo: ReviewState["demo"] = {}) {
  await page.clock.setFixedTime(new Date(UI_QUALITY.demoNow));
  await useReviewState(
    page.context(),
    route,
    { id: "normal", label: "Demo", demo },
    UI_QUALITY_BASES.web,
  );
  await page.goto(path);
  await expect(main(page)).toBeVisible();
}

test.describe("UXD-39 · Control sanitario", () => {
  test("rutas de lista y ficha sin sesión demo devuelven HTTP 404 antes del login", async ({
    request,
  }) => {
    for (const item of REVIEW_ROUTES.filter((candidate) =>
      candidate.path.startsWith("/sanitario/"),
    )) {
      const response = await request.get(item.path, { maxRedirects: 0 });
      expect(response.status(), item.path).toBe(404);
      expect(await response.text()).not.toContain("Datos ficticios");
    }
  });
  test("submenú, ficha, evidencia y orden de ida y vuelta con teclado", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await open(page, "/branches");
    const menu = page.getByRole("navigation", { name: "Navegación principal", exact: true });
    await menu.getByRole("link", { name: "Insumos y refacciones" }).focus();
    const links = menu.getByRole("list", { name: "Control sanitario" }).getByRole("link");
    await expect(links).toHaveText(sections.map(([, label]) => label));
    await page.keyboard.press("Tab");
    await expect(links.first()).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(main(page)).toContainText("cada 4 días");
    await main(page)
      .getByRole("combobox", { name: "Sucursal", exact: true })
      .selectOption({ label: "Centro Monterrey" });
    await expect(page).toHaveURL(/ubicacion=Centro\+Monterrey/);
    const origin = page.url();
    const row = main(page).getByRole("link", { name: sections[0][2] });
    await row.press("Enter");
    await expect(main(page).getByRole("region", { name: "Evidencia y seguimiento" })).toContainText(
      "Fotos de antes y después",
    );
    const record = page.url();
    await main(page).getByRole("link", { name: "Ver orden OT-000015" }).press("Enter");
    await expect(main(page).getByRole("heading", { level: 1 })).toHaveText("Detalle de la orden");
    await expect(main(page)).toContainText("Sanitización del depósito de hielo");
    await main(page)
      .getByRole("link", { name: "Ver registro sanitario y evidencia" })
      .press("Enter");
    await expect(page).toHaveURL(record);
    await expect(main(page)).toContainText("Concentración");
    await main(page).getByRole("link", { name: "Volver a Bitácora sanitaria" }).press("Enter");
    await expect(row).toBeFocused();
    await expect(page).toHaveURL(origin);
    for (const [, label] of sections.slice(1)) {
      await menu.getByRole("link", { name: label, exact: true }).press("Enter");
      await expect(main(page).getByRole("heading", { level: 1 })).toHaveText(label);
    }
  });
  test("simula lecturas sin enviar datos de máquina, conserva filtros, orden y foco", async ({
    page,
  }) => {
    await open(page, route.path + "?vista=bloques&orden=registro&direccion=asc&q=Ju%C3%A1rez");
    const url = page.url();
    await main(page).getByRole("button", { name: "Nueva lectura" }).press("Enter");
    const dialog = page.getByRole("dialog", { name: "Lectura de ejemplo" });
    await expect(dialog.getByRole("combobox", { name: "Máquina" })).toBeVisible();
    await expect(dialog.getByText(/referencia, sin validar/)).toHaveCount(4);
    const sent = page.waitForRequest(
      (req) => req.url().endsWith("/api/plantillas") && req.method() === "POST",
    );
    await dialog.getByRole("button", { name: "Simular registro" }).press("Enter");
    expect((await sent).postData()).not.toMatch(/Juárez|ICE24-MTY|NOM-127/);
    await expect(dialog).toContainText("Registro simulado");
    await dialog.getByRole("button", { name: "Listo" }).press("Enter");
    const link = main(page).getByRole("link", { name: /Ver registro Calidad del agua/ });
    await link.press("Enter");
    await expect(
      main(page)
        .getByRole("region", { name: "Parámetros y referencias" })
        .getByText(/referencia, sin validar/),
    ).toHaveCount(4);
    await main(page).getByRole("link", { name: "Volver a Bitácora sanitaria" }).press("Enter");
    await expect(page).toHaveURL(url);
    await expect(link).toBeFocused();
  });
  for (const persona of [
    "admin",
    "technician",
    "readonly",
    "ice24",
    "platform",
    "owner",
  ] as const) {
    test(`consulta y registro de ${persona}`, async ({ page }) => {
      await open(page, route.path, { persona, mode: persona === "owner" ? "READ_ONLY" : "ACTIVE" });
      await expect(main(page).getByRole("button", { name: "Nueva lectura" })).toHaveCount(
        persona === "admin" ? 1 : 0,
      );
      if (persona === "ice24") {
        await expect(page.getByRole("list", { name: "Control sanitario" })).toHaveCount(0);
        await expect(page.getByRole("navigation", { name: "Control sanitario" })).toHaveCount(0);
        await expect(main(page).getByRole("link", { name: /Ver registro/ })).toHaveCount(0);
      } else {
        await expect(main(page)).toContainText("Fábrica Centro");
        if (persona === "admin" || persona === "technician") {
          await expect(main(page)).not.toContainText("Cumbres");
          await page.goto("/sanitario/analisis/muestra-ICE24-MTY-0004");
          await expect(page.locator("body")).not.toContainText("Bruma Norte");
        }
      }
    });
  }
  for (const width of [320, 360, 390, 640, 768, 1280, 1440, 1920]) {
    test(`tres listas y fichas a ${width} px, teclado y nombres accesibles`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await open(page);
      for (const [key, label, linkName] of sections) {
        if (key !== "bitacora") await page.goto(`/sanitario/${key}`);
        await expect(main(page).getByRole("heading", { level: 1 })).toHaveText(label);
        await expect(
          width >= 1200
            ? page
                .locator(".shell-sidebar")
                .getByRole("list", { name: "Control sanitario" })
                .getByRole("link")
            : main(page).getByRole("navigation", { name: "Control sanitario" }).getByRole("link"),
        ).toHaveCount(3);
        for (const detail of [false, true]) {
          if (detail) await main(page).getByRole("link", { name: linkName }).press("Enter");
          await expect(main(page)).toContainText("Datos ficticios");
          if (detail) {
            await expect(
              main(page).getByRole("region", { name: "Datos del registro" }),
            ).toContainText("Responsable");
            await expect(
              main(page).getByRole("region", { name: "Evidencia y seguimiento" }),
            ).toBeVisible();
            if (key === "analisis") {
              await expect(main(page)).toContainText("Fuera de rango");
              await expect(main(page)).toContainText("NOM-201-SSA1-2015");
              await expect(main(page)).toContainText("referencia, sin validar");
            }
            if (key === "verificaciones") await expect(main(page)).toContainText("Fecha de cierre");
            await main(page)
              .locator("dd")
              .last()
              .evaluate((el) => {
                el.textContent = "Seguimiento de una incidencia con texto largo. ".repeat(12);
              });
          }
          if (width === 1280)
            await page.evaluate(() => {
              document.documentElement.style.zoom = "2";
            });
          expect(
            await page.evaluate(() => document.documentElement.scrollWidth),
          ).toBeLessThanOrEqual(width);
          if (width === 320) expect(await seriousViolations(page)).toEqual([]);
        }
      }
    });
  }
});
