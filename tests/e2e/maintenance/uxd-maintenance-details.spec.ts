import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import {
  DEMO_COOKIE,
  defaultDemoState,
  encodeDemoState,
  type DemoState,
} from "../../../apps/private-web/src/server/demo/state";
import { UI_QUALITY } from "../../visual/review-page";
import { seriousViolations } from "../accessibility/axe";
import { reportTicketWithPhoto } from "./ticket-photo-flow";
import { assignDemoWorkOrder } from "./work-order-flow";

const ticketPath = "/maintenance/tickets/70000000-0000-4000-8000-000000000384";
const orderPath = "/maintenance/work-orders/10000000-0000-4000-8000-0000000007d0";
const activeMain = (page: Page) => page.locator("main:visible");
async function ready(page: Page) {
  await expect(activeMain(page)).toHaveCount(1);
  await expect(activeMain(page)).toHaveAttribute("data-page-ready", "true");
}
async function demo(page: Page, state: Partial<DemoState> = {}) {
  await page.clock.setFixedTime(new Date(UI_QUALITY.demoNow));
  await page.context().addCookies([
    {
      name: DEMO_COOKIE,
      value: encodeDemoState({ ...defaultDemoState(), ...state }),
      url: `http://localhost:${UI_QUALITY.webPort}`,
      httpOnly: true,
    },
  ]);
}
const locationPath = (page: Page) =>
  page.evaluate(() => {
    const query = new URLSearchParams(location.search);
    query.sort();
    return `${location.pathname}?${query}`;
  });
async function fits(page: Page) {
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
    .toBe(true);
}

test.describe("UXD-23 · reportar, ticket, orden y regreso", () => {
  for (const width of [375, 1280])
    test(`tablero completo con más de 20 pendientes a ${width}, retorno y límite independiente de lista`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await demo(page);
      await page.goto("/maintenance/work-orders?view=assigned&vista=bloques&limit=100&mostrar=20");
      await ready(page);
      const board = page.getByRole("list", { name: "Tablero de órdenes" });
      const pending = board.getByRole("region", { name: "Pendientes de iniciar · 24 órdenes" });
      await expect(pending.getByRole("link", { name: /^Ver orden/ })).toHaveCount(24);
      for (const [label, count] of [
        ["En atención", 8],
        ["Con seguimiento", 16],
        ["Correcciones registradas", 8],
        ["Cierre conforme", 8],
      ] as const) {
        const column = board.getByRole("region", { name: `${label} · ${count} órdenes` });
        await expect(column.getByRole("link", { name: /^Ver orden/ })).toHaveCount(count);
        await expect(column.getByText("Sin órdenes", { exact: true })).toHaveCount(0);
      }
      await expect(page.getByRole("button", { name: "Cargar más órdenes" })).toHaveCount(0);
      await expect(page.getByRole("button", { name: "Anuladas · 8 órdenes" })).toBeVisible();
      await expect(
        page.getByText("Mostrando 64 de 72 órdenes cargadas en esta página."),
      ).toBeVisible();
      const target = board
        .getByRole("region", { name: "Cierre conforme · 8 órdenes" })
        .getByRole("link", { name: /^Ver orden/ })
        .last();
      const id = await target.getAttribute("id");
      await target.scrollIntoViewIfNeeded();
      await target.focus();
      const before = await target.boundingBox();
      await target.press("Enter");
      await ready(page);
      await page.getByRole("link", { name: "Volver a órdenes", exact: true }).click();
      await ready(page);
      await expect(page.locator(`[id="${id}"]`)).toBeFocused();
      await expect
        .poll(async () =>
          Math.abs((await page.locator(`[id="${id}"]`).boundingBox())!.y - before!.y),
        )
        .toBeLessThan(48);
      const query = new URL(page.url()).searchParams;
      expect(Object.fromEntries(query)).toMatchObject({
        view: "assigned",
        vista: "bloques",
        limit: "100",
        mostrar: "20",
      });
      expect(query.has("orden")).toBe(false);
      expect(query.has("direccion")).toBe(false);
      await page.getByRole("radio", { name: "Lista", exact: true }).click();
      await expect(page).toHaveURL(/vista=lista/);
      await ready(page);
      await expect(page.locator("main:visible a[data-row-link]")).toHaveCount(20);
      await expect(page.locator("main:visible [aria-sort]")).toHaveCount(0);
      await expect(page.getByRole("button", { name: "Cargar más órdenes" })).toBeVisible();
      await fits(page);
      await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
      expect(await seriousViolations(page)).toEqual([]);
    });

  for (const width of [375, 1440])
    test(`recorrido completo a ${width} con servicios de escritura simulados explícitamente`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await demo(page);
      await page.goto("/maintenance/tickets?vista=lista&sort=recent&limit=10");
      await ready(page);
      await page.getByRole("link", { name: "Reportar una falla", exact: true }).click();
      await ready(page);
      await reportTicketWithPhoto(page);
      await page.getByRole("link", { name: "Ver ticket", exact: true }).click();
      await ready(page);
      await expect(activeMain(page).locator(".ids-page-header")).toContainText("TKT-000001");
      await expect(page.getByRole("link", { name: /^Volver (?:a |al )/ })).toHaveCount(1);
      await page.getByRole("link", { name: "Asignar técnico", exact: true }).click();
      const order = await assignDemoWorkOrder(page);
      await page.getByRole("link", { name: "Ver orden actualizada", exact: true }).click();
      await ready(page);
      await expect(activeMain(page).locator(".ids-page-header")).toContainText(order.folio);
      const submitted: Record<string, unknown>[] = [];
      // The PostgreSQL integration suite validates the actual command. This browser boundary
      // fixture checks submitted values and the UI response without claiming demo persistence.
      await page.context().route(`**/api/work-orders/${order.id}/assignment`, async (route) => {
        const request = route.request();
        const form = await new Request(request.url(), {
          method: "POST",
          headers: request.headers(),
          body: new Uint8Array(request.postDataBuffer()!),
        }).formData();
        submitted.push(JSON.parse(String(form.get("data"))) as Record<string, unknown>);
        await route.fulfill({ json: { ...order, rowVersion: 2 } });
      });
      const change = page.getByRole("button", { name: "Cambiar responsable", exact: true });
      await expect(change).toBeEnabled();
      await page
        .getByLabel("Motivo", { exact: false })
        .fill("Confirmar responsable de demostración");
      await change.click();
      await expect(
        page.getByRole("heading", { name: "Orden guardada", exact: true }),
      ).toBeVisible();
      expect(submitted).toEqual([
        { assigneeId: order.assigneeId, reason: "Confirmar responsable de demostración" },
      ]);
      await page.getByRole("link", { name: "Volver al ticket", exact: true }).click();
      await ready(page);
      await expect(
        page.getByRole("heading", { name: "Detalle del ticket", exact: true }),
      ).toBeVisible();
      await page.getByRole("link", { name: "Volver a tickets", exact: true }).click();
      await ready(page);
      await expect(
        page.locator("main a[data-row-link]").filter({ hasText: "TKT-000001" }),
      ).toBeFocused();
      expect(new URL(page.url()).searchParams.get("sort")).toBe("recent");
      expect(new URL(page.url()).searchParams.get("limit")).toBe("10");
      await fits(page);
    });

  for (const width of [375, 1280])
    for (const view of ["lista", "bloques"])
      test(`${view} a ${width}: vuelve desde ticket a orden y colección con foco y posición`, async ({
        page,
      }) => {
        await page.setViewportSize({ width, height: 660 });
        await demo(page);
        await page.goto(
          `/maintenance/work-orders?view=assigned&vista=${view}&limit=100&mostrar=100&anuladas=1&orden=due&direccion=desc`,
        );
        await ready(page);
        const corrections = page.getByRole("region", { name: /^Correcciones registradas ·/ });
        const target = corrections.getByRole("link", { name: /^Ver orden OT-/ }).last();
        const id = await target.getAttribute("id");
        expect(id).toBeTruthy();
        await target.scrollIntoViewIfNeeded();
        await target.focus();
        const before = await target.boundingBox();
        const original = await locationPath(page);
        const lane = page.getByRole("region", {
          name: "Carril del tablero de órdenes",
          exact: true,
        });
        const laneBefore =
          view === "bloques"
            ? await lane.evaluate((element) => ({ x: element.scrollLeft, y: element.scrollTop }))
            : null;
        if (laneBefore) {
          if (width < 768) expect(laneBefore.x).toBe(0);
          else expect(laneBefore.x).toBeGreaterThan(0);
          expect(laneBefore.y).toBeGreaterThan(0);
        } else expect(await page.evaluate(() => scrollY)).toBeGreaterThan(0);
        await target.press("Enter");
        await ready(page);
        const source = page.getByRole("link", { name: /^Ver ticket TKT-/ });
        const sourceId = await source.getAttribute("id");
        await source.scrollIntoViewIfNeeded();
        const sourceBefore = await source.boundingBox();
        await source.click();
        await ready(page);
        await expect(page.getByRole("link", { name: /^Volver (?:a |al )/ })).toHaveCount(1);
        await page.getByRole("link", { name: "Volver a la orden", exact: true }).click();
        await ready(page);
        const sourceAgain = page.locator(`[id="${sourceId}"]`);
        await expect(sourceAgain).toBeFocused();
        await expect
          .poll(async () => Math.abs((await sourceAgain.boundingBox())!.y - sourceBefore!.y))
          .toBeLessThan(48);
        await page.getByRole("link", { name: "Volver a órdenes", exact: true }).click();
        await ready(page);
        await expect.poll(() => locationPath(page)).toBe(original);
        const restored = page.locator(`[id="${id}"]`);
        await expect(restored).toBeFocused();
        await expect(restored).toBeInViewport();
        await expect
          .poll(async () => Math.abs((await restored.boundingBox())!.y - before!.y))
          .toBeLessThan(48);
        if (laneBefore) {
          await expect
            .poll(() => lane.evaluate((element) => element.scrollLeft))
            .toBe(laneBefore.x);
          await expect.poll(() => lane.evaluate((element) => element.scrollTop)).toBe(laneBefore.y);
        }
        await expect(
          page.getByRole("radio", { name: view === "lista" ? "Lista" : "Tablero", exact: true }),
        ).toBeChecked();
        await expect(page.getByRole("button", { name: /^Anuladas ·/ })).toHaveAttribute(
          "aria-expanded",
          "true",
        );
        await fits(page);
      });

  test("enlaces directos y orígenes inválidos tienen destino local seguro; consulta conserva permisos", async ({
    page,
  }) => {
    await demo(page);
    for (const path of [ticketPath, orderPath])
      for (const from of [
        "",
        "https://evil.test/maintenance/work-orders",
        "/maintenance/work-orders/new",
        "/users",
      ]) {
        await page.goto(`${path}${from ? `?desde=${encodeURIComponent(from)}` : ""}`);
        await ready(page);
        const back = page.getByRole("link", { name: /^Volver (?:a |al )/ });
        await expect(back).toHaveCount(1);
        const href = (await back.getAttribute("href"))!;
        expect(href).toMatch(/^\/maintenance\/(?:tickets|work-orders)\?volverA=/);
        expect(href).not.toContain("evil.test");
      }
    await demo(page, { persona: "readonly" });
    await page.goto(ticketPath);
    await ready(page);
    await expect(
      page.getByRole("button", { name: "Guardar diagnóstico", exact: true }),
    ).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Asignar técnico", exact: true })).toHaveCount(0);
    await page.goto(orderPath);
    await ready(page);
    await expect(
      page.getByRole("button", { name: "Cambiar responsable", exact: true }),
    ).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Iniciar orden", exact: true })).toHaveCount(0);
  });

  test("revisión no conforme y reapertura siguen visibles sin inventar otra etapa", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 900 });
    await demo(page, { maintenance: "operation" });
    await page.goto("/maintenance/work-orders?view=assigned&vista=bloques");
    await ready(page);
    const attention = page.getByRole("region", { name: /^En atención ·/ });
    await attention.getByRole("link", { name: "Ver orden OT-000004", exact: true }).click();
    await ready(page);
    await expect(page.getByRole("list", { name: "Línea de estados de la orden" })).toContainText(
      "Reapertura autorizada de demostración",
    );
    await page.getByRole("link", { name: "Volver a órdenes", exact: true }).click();
    await ready(page);
    const followup = page.getByRole("region", { name: /^Con seguimiento ·/ });
    await followup.getByRole("link", { name: "Ver orden OT-000010", exact: true }).click();
    await ready(page);
    await expect(
      page.getByText(
        "Revisión de demostración: resultado no conforme. Requiere seguimiento de la incidencia.",
      ),
    ).toBeVisible();
    const detailOrigin = await locationPath(page);
    await page.getByRole("link", { name: "Revisar y corregir", exact: true }).click();
    await ready(page);
    await expect(activeMain(page)).toHaveAttribute("id", "main-content");
    await expect(page.getByRole("navigation", { name: "Ruta de navegación" })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Revisiones", exact: true })).toBeVisible();
    await expect(activeMain(page)).toContainText("No conforme");
    expect(await seriousViolations(page)).toEqual([]);
    await page.getByRole("link", { name: "Volver a la orden", exact: true }).click();
    await ready(page);
    await expect(page.locator("#order-review")).toBeFocused();
    await expect.poll(() => locationPath(page)).toBe(detailOrigin);
    await page.getByRole("link", { name: "Volver a órdenes", exact: true }).click();
    await ready(page);
    await expect(
      page.getByRole("link", { name: "Ver orden OT-000010", exact: true }),
    ).toBeFocused();
    await expect(page.getByRole("radio", { name: "Tablero", exact: true })).toBeChecked();
  });

  test("selector con teclado y descripción larga conservan reflow a zoom 200%", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await demo(page);
    await page.goto("/maintenance/tickets/new");
    await ready(page);
    await page.addStyleTag({ content: "html { zoom: 2; }" });
    const machine = page.getByRole("combobox", { name: "Máquina", exact: true });
    await expect(page.getByLabel("Buscar máquina", { exact: true })).toHaveCount(0);
    await machine.fill("Juárez");
    await machine.press("ArrowDown");
    await machine.press("Enter");
    await expect(machine).toHaveValue(/ICE24-MTY-0001/);
    await expect(machine).toBeFocused();
    await page
      .getByLabel("¿Qué falla observaste?")
      .fill("Descripción ficticia extensa para verificar ajuste y lectura. ".repeat(40));
    for (const section of ["Máquina", "Falla", "Fotos"])
      await expect(
        page.getByRole("heading", { level: 2, name: section, exact: true }),
      ).toBeVisible();
    await fits(page);
    expect(await seriousViolations(page)).toEqual([]);
  });
});

// The shared visual gallery covers 375/768/1280/1440. These captures cover the two extra
// required widths in the same official Playwright container and with the same frozen clock.
for (const width of [360, 1920])
  test.describe(`UXD-23 · capturas a ${width} px`, () => {
    test.use({ viewport: { width, height: 1000 } });
    for (const [id, path, operation] of [
      ["reporte", "/maintenance/tickets/new", false],
      ["ticket", ticketPath, false],
      ["orden", orderPath, false],
      ["tablero", "/maintenance/work-orders?view=assigned&vista=bloques", true],
    ] as const)
      test(id, async ({ page }) => {
        await demo(page, operation ? { maintenance: "operation" } : {});
        await page.goto(path);
        await ready(page);
        await page.evaluate(() => document.fonts.ready);
        await fits(page);
        expect(await seriousViolations(page)).toEqual([]);
        await expect(page).toHaveScreenshot(`uxd23-${id}--${width}.png`, {
          fullPage: true,
          stylePath: join(import.meta.dirname, "../../visual/screenshot.css"),
        });
      });
  });
