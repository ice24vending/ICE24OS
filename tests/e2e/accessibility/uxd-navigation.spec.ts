import { expect, test, type Page } from "@playwright/test";
import { UI_QUALITY, UI_QUALITY_BASES, useReviewState } from "../../visual/review-page";
import { REVIEW_ROUTES, type ReviewState } from "../../visual/ux-review.routes";
import { seriousViolations } from "./axe";

const route = REVIEW_ROUTES.find((item) => item.id === "shell")!;
const main = (page: Page) => page.locator("#main-content:visible");
const menu = (page: Page) =>
  page.getByRole("navigation", { name: "Navegación principal", exact: true });
const help = (page: Page) => page.getByRole("button", { name: "¿Cómo funciona?", exact: true });

async function open(page: Page, path: string, demo: ReviewState["demo"] = {}) {
  await page.clock.setFixedTime(new Date(UI_QUALITY.demoNow));
  await useReviewState(
    page.context(),
    route,
    { id: "normal", label: "Demo", demo },
    UI_QUALITY_BASES.web,
  );
  await page.goto(path);
  await expect(main(page)).toHaveAttribute("data-page-ready", "true");
}

test.describe("UXD-31 · Navegación y ayuda", () => {
  for (const width of [320, 360, 375, 768, 1280, 1440, 1920]) {
    test(`menú, selección y ayuda por teclado a ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 812 });
      await open(page, "/branches?q=Cumbres&vista=bloques&orden=machines");
      const url = page.url();
      const card = page.getByRole("article", { name: "Cumbres" });
      await expect(card).toBeVisible();
      await expect(page.getByRole("radio", { name: "Tarjetas" })).toBeChecked();
      if (width < 768) {
        const bottom = page.getByRole("navigation", { name: "Navegación inferior" });
        await expect(bottom.getByRole("link")).toHaveText([
          "Resumen",
          "Máquinas",
          "Mantenimiento",
          "Perfil",
        ]);
        expect(
          await bottom.locator("a,button").evaluateAll((items) =>
            items.every((item) => {
              const r = item.getBoundingClientRect();
              return (
                r.width >= 44 &&
                r.height >= 44 &&
                r.left >= 0 &&
                r.right <= innerWidth &&
                item.scrollWidth <= item.clientWidth
              );
            }),
          ),
        ).toBe(true);
      }
      const trigger = page.getByRole("button", {
        name: width < 768 ? "Más" : "Abrir menú",
        exact: true,
      });
      if (width < 1024) await trigger.press("Enter");
      await expect(menu(page).locator('[aria-current="page"]')).toHaveText("Sucursales");
      await expect(menu(page).getByRole("button")).toHaveCount(0);
      await expect(
        menu(page).getByRole("list", { name: "Mantenimiento" }).getByRole("link"),
      ).toHaveText(["Calendario", "Actividades", "Tickets", "Órdenes", "Insumos y refacciones"]);
      if (width < 1024) {
        await page.keyboard.press("Escape");
        await expect(trigger).toBeFocused();
      }
      await card.scrollIntoViewIfNeeded();
      const scroll = await page.evaluate(() => window.scrollY);
      await help(page).press("Enter");
      const dialog = page.getByRole("dialog", { name: /Directorio/ });
      await expect(dialog.getByRole("listitem")).toHaveCount(3);
      await expect(dialog.getByRole("button", { name: "Entendido" })).toBeFocused();
      expect(await seriousViolations(page)).toEqual([]);
      await page.keyboard.press("Escape");
      await expect(help(page)).toBeFocused();
      expect(page.url()).toBe(url);
      expect(await page.evaluate(() => window.scrollY)).toBe(scroll);
      await expect(card).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      await card.getByRole("link").click();
      await page.getByRole("link", { name: "Volver a Sucursales" }).click();
      await expect(page).toHaveURL(url);
      await expect(card.getByRole("link")).toBeFocused();
      if (width < 1024) await trigger.click();
      await expect(menu(page).locator('[aria-current="page"]')).toHaveText("Sucursales");
    });
  }

  test("desde Resumen abre las pestañas correctas y conserva la ruta al volver", async ({
    page,
  }) => {
    await open(page, "/summary");
    const nav = menu(page);
    await nav.getByRole("link", { name: "Solicitudes" }).click();
    await expect(main(page).getByRole("heading", { level: 1 })).toHaveText("Solicitudes");
    await expect(nav.locator('[aria-current="page"]')).toHaveText("Solicitudes");
    const editor = main(page).locator("details").filter({ hasText: "Nueva solicitud" });
    await expect(editor).toBeVisible();
    await expect(editor).toHaveJSProperty("open", false);
    await nav.getByRole("link", { name: "Máquinas", exact: true }).click();
    await expect(nav.locator('[aria-current="page"]')).toHaveText("Máquinas");
    await expect(main(page)).toHaveAttribute("data-page-ready", "true");
    await nav.getByRole("link", { name: "Transferencias" }).click();
    await expect(main(page).getByRole("heading", { level: 1 })).toHaveText("Transferencias");
    await expect(nav.locator('[aria-current="page"]')).toHaveText("Transferencias");
    await expect(main(page)).toHaveAttribute("data-page-ready", "true");
    await nav.getByRole("link", { name: "Usuarios", exact: true }).click();
    await expect(nav.locator('[aria-current="page"]')).toHaveText("Usuarios");
    await expect(main(page)).toHaveAttribute("data-page-ready", "true");
    await expect(page).toHaveURL(/account\?pestana=usuarios/);
    await page.reload();
    await expect(main(page).getByRole("heading", { level: 1 })).toHaveText("Usuarios");
    await expect(nav.locator('[aria-current="page"]')).toHaveText("Usuarios");
    await expect(main(page)).toHaveAttribute("data-page-ready", "true");
    await nav.getByRole("link", { name: "Componentes y frecuencias" }).click();
    await expect(page).toHaveURL(/account\?pestana=configuracion/);
    await page.reload();
    await expect(main(page).getByRole("heading", { level: 1 })).toHaveText(
      "Componentes y frecuencias",
    );
    await expect(nav.locator('[aria-current="page"]')).toHaveText("Componentes y frecuencias");
    await page.goBack();
    await expect(nav.locator('[aria-current="page"]')).toHaveText("Usuarios");
    await nav.getByRole("link", { name: "Ejemplos de interfaz" }).click();
    await expect(page).toHaveURL(/\/plantillas$/);
    await expect(main(page).getByRole("heading", { level: 1 })).toHaveText("Ejemplos de interfaz");
    await page.goBack();
    await expect(nav.locator('[aria-current="page"]')).toHaveText("Usuarios");
  });

  test("el enlace de alta sigue abriendo la solicitud nueva", async ({ page }) => {
    await open(page, "/machines?pestana=requests");
    await expect(menu(page).locator('[aria-current="page"]')).toHaveText("Solicitudes");
    await expect(
      main(page).locator("details").filter({ hasText: "Nueva solicitud" }),
    ).toHaveJSProperty("open", true);
  });

  test("Más abre las secciones de Mantenimiento y Documentos y Perfil sigue a un toque", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await open(page, "/summary");
    const bottom = page.getByRole("navigation", { name: "Navegación inferior" });
    const more = bottom.getByRole("button", { name: "Más" });
    await more.click();
    for (const [label, path] of [
      ["Actividades", "/maintenance?view=list"],
      ["Tickets", "/maintenance/tickets"],
      ["Órdenes", "/maintenance/work-orders"],
      ["Insumos y refacciones", "/maintenance/parts"],
      ["Calendario", "/maintenance"],
      ["Archivos privados", "/files"],
    ] as const) {
      await menu(page).getByRole("link", { name: label, exact: true }).click();
      await expect(page).toHaveURL(path);
      await expect(main(page)).toHaveAttribute("data-page-ready", "true");
      await expect(menu(page)).toBeHidden();
      await more.click();
      await expect(menu(page).locator('[aria-current="page"]')).toHaveText(label);
      await expect(menu(page).locator('[aria-current="page"]')).toBeInViewport();
    }
    await page.keyboard.press("Escape");
    const profile = bottom.getByRole("link", { name: "Perfil" });
    await profile.click();
    await expect(page).toHaveURL("/profile");
    await expect(profile).toHaveAttribute("aria-current", "page");
  });

  test("un menú contraído se puede abrir con el teclado y el avatar lleva a Perfil", async ({
    page,
  }) => {
    await open(page, "/machines");
    const tabs = main(page).getByRole("navigation", { name: "Secciones" });
    await expect(tabs).toBeHidden();
    await page.getByRole("button", { name: "Contraer menú" }).click();
    await expect(tabs).toBeVisible();
    await expect(page.getByRole("button", { name: "Expandir menú" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Expandir menú" })).toBeFocused();
    await menu(page).getByRole("link", { name: "Solicitudes" }).focus();
    await page.keyboard.press("Tab");
    await expect(menu(page).getByRole("link", { name: "Calendario" })).toBeFocused();
    await page
      .locator(".shell-foot")
      .getByRole("link", { name: /Mi perfil/ })
      .click();
    await expect(page).toHaveURL(/\/profile$/);
    for (const name of [
      "Datos de perfil",
      "Verificación en dos pasos",
      "Tus sesiones",
      "Rol y alcance",
      "Mi actividad reciente",
    ]) {
      await expect(main(page).getByRole("heading", { name, exact: true })).toBeVisible();
    }
  });

  test("cerrar la ayuda mantiene la selección en el panel de Avisos", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page, "/notifications");
    const link = page.getByRole("link", { name: "Ver detalle" }).first();
    await link.click();
    const panel = page.getByRole("region", { name: "Detalle del aviso" });
    await expect(panel).toBeVisible();
    await help(page).click();
    await page.getByRole("button", { name: "Entendido" }).click();
    await expect(help(page)).toBeFocused();
    await expect(panel).toBeVisible();
    await expect(link).toHaveAttribute("aria-current", "true");
  });

  for (const [persona, mode, tip] of [
    ["owner", "ACTIVE", "Revisa el cierre"],
    ["technician", "ACTIVE", "Registra el trabajo"],
    ["readonly", "ACTIVE", null],
    ["owner", "READ_ONLY", null],
  ] as const) {
    test(`Órdenes · ${persona} · ${mode} · guía limitada al rol y zoom al 200 %`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 900 });
      await open(page, "/maintenance/work-orders", { persona, mode, maintenance: "operation" });
      await page.evaluate(() => {
        document.documentElement.style.zoom = "2";
        const user = document.querySelector(".shell-user__name")!;
        user.textContent = "Nombre de prueba muy largo ".repeat(6);
      });
      await expect(menu(page).locator('[aria-current="page"]')).toHaveText("Órdenes");
      await help(page).click();
      const dialog = page.getByRole("dialog", { name: /Órdenes/ });
      await expect(dialog.getByRole("listitem")).toHaveCount(tip ? 3 : 2);
      if (tip) await expect(dialog).toContainText(tip);
      expect(
        await dialog.evaluate(
          (el) =>
            el.scrollWidth <= el.clientWidth && document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await dialog.getByRole("button", { name: "Cerrar", exact: true }).click();
      await expect(help(page)).toBeFocused();
    });
  }
});
