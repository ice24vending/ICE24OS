import { expect, test, type Page } from "@playwright/test";
import { DEMO_ACCOUNTS } from "../../../apps/private-web/src/server/demo/fixtures";
import { UI_QUALITY, UI_QUALITY_BASES, useReviewState } from "../../visual/review-page";
import { REVIEW_ROUTES, type ReviewState } from "../../visual/ux-review.routes";
import { seriousViolations } from "./axe";

const route = REVIEW_ROUTES.find((r) => r.id === "resumen")!;
const machines = DEMO_ACCOUNTS.polar.machines;
const cumbres = machines.find((m) => m.name === "Purificadora Cumbres")!;
const ready = async (page: Page) =>
  expect(page.locator("main#main-content:visible")).toHaveAttribute("data-page-ready", "true");
async function open(page: Page, path: string, demo: ReviewState["demo"] = {}) {
  await page.clock.setFixedTime(new Date(UI_QUALITY.demoNow));
  await useReviewState(
    page.context(),
    route,
    { id: "normal", label: "Operación", demo },
    UI_QUALITY_BASES.web,
  );
  await page.goto(path);
  await ready(page);
}
async function reflow(page: Page) {
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
    .toBe(true);
}

test.describe("UXD-32 · Resumen e inventario", () => {
  for (const width of [320, 1280]) {
    for (const path of ["/summary", "/summary?pendientes=todos"]) {
      test(`avisos fijados bajo los indicadores en ${path} a ${width}`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        const indicators = page.getByRole("region", { name: "Indicadores", exact: true });
        const alerts = page.getByRole("region", { name: "Avisos críticos sin enterado" });
        const expanded = path.includes("pendientes");
        const board = page.locator(
          expanded ? ".summary-screen__expanded" : ".summary-screen__overview",
        );
        // Measure the actual space between sections, including any hidden but in-flow content.
        const checkOrder = async (pinned: boolean) => {
          await expect(alerts).toHaveCount(pinned ? 1 : 0);
          await expect(
            board.getByRole("heading", { name: "Máquinas que requieren atención" }),
          ).toBeVisible();
          await expect(
            board.getByRole("heading", { name: "Estado operativo de máquinas" }),
          ).toHaveCount(expanded ? 0 : 1);
          const gap = await indicators.evaluate((node) =>
            parseFloat(getComputedStyle(node.parentElement!).rowGap),
          );
          const sections = pinned ? [indicators, alerts, board] : [indicators, board];
          for (const [index, section] of sections.slice(1).entries()) {
            const previous = await sections[index]!.elementHandle();
            const separation = await section.evaluate(
              (node, before) =>
                before.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING
                  ? node.getBoundingClientRect().top - before.getBoundingClientRect().bottom
                  : -1,
              previous,
            );
            expect(separation).toBeCloseTo(gap, 0);
          }
          await reflow(page);
        };
        await open(page, path, { maintenance: "operation-empty" });
        await checkOrder(false);
        await open(page, path, { maintenance: "alert-announcement" });
        await checkOrder(true);
        await indicators.getByRole("link").last().focus();
        await page.keyboard.press("Tab");
        await expect(alerts.getByRole("button", { name: "Ver detalle" })).toBeFocused();
        await page.keyboard.press("Tab");
        const acknowledge = alerts.getByRole("button", { name: "Marcar enterado" });
        await expect(acknowledge).toBeFocused();
        await page.keyboard.press("Enter");
        await expect(
          page.getByRole("status").filter({ hasText: "el cambio quedó auditado" }),
        ).toHaveCount(1);
        await expect(acknowledge).toBeFocused();
      });
    }
  }

  for (const width of [320, 375])
    test("el historial admite descripciones largas de tickets a " + width, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await open(page, "/machines/" + machines[0]!.id);
      await page.getByRole("tab", { name: "Historial" }).click();
      await page.getByRole("radio", { name: "Tickets", exact: true }).click();
      const ticket = page.locator('main table a[href^="/maintenance/tickets/"]').first();
      await expect(ticket).toBeVisible();
      await ticket.focus();
      await expect(ticket).toBeFocused();
      await reflow(page);
      expect(await ticket.evaluate((link) => link.scrollWidth <= link.clientWidth + 1)).toBe(true);
    });

  for (const width of [320, 360, 375, 768, 1280, 1440, 1920]) {
    test("pendientes, causa y regreso por teclado a " + width, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await open(page, "/summary");
      const preview = page.locator("main .summary-attention");
      const rows = preview.locator("a[data-row-link]");
      await expect(rows).toHaveCount(3);
      await expect(preview.getByRole("region", { name: "Urgentes" }).locator("li")).toHaveCount(3);
      const firstThree = await rows.evaluateAll((links) => links.map((link) => link.id));
      const titles = await page.locator("main h2").allTextContents();
      expect(titles).toContain("Estado operativo de máquinas");
      expect(titles.indexOf("Estado operativo de máquinas")).toBeLessThan(
        titles.indexOf("Máquinas que requieren atención"),
      );
      expect(titles.indexOf("Máquinas que requieren atención")).toBeLessThan(
        titles.indexOf("Vista rápida de máquinas"),
      );
      expect(titles.indexOf("Vista rápida de máquinas")).toBeLessThan(
        titles.indexOf("Tickets de hoy por estado y prioridad"),
      );
      await reflow(page);
      await preview.getByRole("link", { name: "Ver pendientes" }).press("Enter");
      await expect(page).toHaveURL(/pendientes=todos/);
      await ready(page);
      await expect(rows).toHaveCount(7);
      const all = await rows.evaluateAll((links) => links.map((link) => link.id));
      expect(new Set(all).size).toBe(7);
      expect(all.slice(0, 3)).toEqual(firstThree);
      await expect(preview.getByRole("region", { name: "Próximas" }).locator("li")).toHaveCount(2);
      await expect(preview.locator("li")).toHaveText(
        Array.from({ length: 7 }, () => /actividad|prioridad/),
      );
      await rows.last().press("Enter");
      await expect(page.getByRole("tab", { name: "Frecuencias y alertas" })).toHaveAttribute(
        "aria-selected",
        "true",
      );
      await page.getByRole("link", { name: "Volver a Resumen", exact: true }).click();
      await expect(rows.last()).toBeFocused();
      await expect(page).toHaveURL(/pendientes=todos$/);
      await reflow(page);
    });
  }
  for (const demo of [
    { persona: "admin" as const },
    { persona: "owner" as const, focus: { branchId: cumbres.branchId, machineId: null } },
  ]) {
    test(
      "el alcance del indicador coincide con la lista para " + demo.persona,
      async ({ page }) => {
        await page.setViewportSize({ width: 1280, height: 900 });
        await open(page, "/summary", { ...demo, maintenance: "operation" });
        const kpis = page.getByRole("region", { name: "Indicadores", exact: true });
        const count = async (name: RegExp) =>
          Number(await kpis.getByRole("link", { name }).locator(".ids-kpi__value").textContent());
        const available = await count(/^Máquinas disponibles/);
        const tickets = await count(/^Tickets abiertos hoy/);
        await kpis.getByRole("link", { name: /^Máquinas disponibles/ }).click();
        await expect(page).toHaveURL(/machines\?estado=available/);
        await ready(page);
        const rows = page.locator("main tbody tr");
        await expect(rows).toHaveCount(available);
        for (const row of await rows.all())
          await expect(row).toContainText(
            demo.persona === "owner" ? "Cumbres" : "Centro Monterrey",
          );
        await page.goto("/summary");
        await ready(page);
        await kpis.getByRole("link", { name: /^Tickets abiertos hoy/ }).click();
        await expect(page).toHaveURL(/metric=open&from=2026-10-20&to=2026-10-20/);
        await ready(page);
        await expect(rows).toHaveCount(tickets);
      },
    );
  }
  test("conserva el foco de retorno si la consulta tarda más que el primer plazo", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 700 });
    await open(page, "/machines?vista=lista&q=Purificadora");
    const row = page.getByRole("link", { name: "Ver máquina " + cumbres.name, exact: true });
    await row.press("Enter");
    await expect(page.locator("main h1")).toHaveText(cumbres.name);
    await ready(page);
    // Keep the real overview request pending until the shell gives focus to the loading main.
    let release!: () => void;
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route("**/api/equipment?*", async (intercepted) => {
      if (new URL(intercepted.request().url()).searchParams.get("path") === "machines/overview")
        await pending;
      await intercepted.continue();
    });
    try {
      await page.getByRole("link", { name: "Volver a Máquinas", exact: true }).click();
      await expect(page.locator('main.machines-screen[data-page-ready="false"]')).toBeFocused();
      await expect(page).toHaveURL(new RegExp("volverA=fila-" + cumbres.id));
    } finally {
      release();
    }
    await expect(row).toBeFocused();
    await expect(page).toHaveURL(/\/machines\?vista=lista&q=Purificadora$/);
  });
  for (const [width, view] of [
    [320, "bloques"],
    [1280, "lista"],
  ] as const) {
    test("Purificadora Cumbres, tres consultas y regreso a " + width, async ({ page }) => {
      await page.setViewportSize({ width, height: 850 });
      // Exercise network reloads on Back even with the frozen demo clock. All requests go through.
      await page.route("**/*", (request) => request.continue());
      const list =
        "/machines?vista=" +
        view +
        "&q=Purificadora&sucursalFiltro=" +
        cumbres.branchId +
        "&estado=out_of_service&orden=next&direccion=desc";
      await open(page, list);
      const row = page.getByRole("link", { name: "Ver máquina " + cumbres.name, exact: true });
      await row.press("Enter");
      await expect(page.locator("main h1")).toHaveText(cumbres.name);
      await ready(page);
      const record = page.url();
      await expect(page.locator(".machine-detail .ids-page-header")).toContainText(cumbres.code);
      await expect(page.locator(".machine-detail .ids-page-header__description")).toHaveText(
        /.+ · Cumbres/,
      );
      await expect(page.getByRole("link", { name: "Reportar falla", exact: true })).toBeVisible();
      expect(
        await page
          .locator("main [role=tablist]")
          .last()
          .evaluate(
            (t) =>
              !!(
                t.compareDocumentPosition(document.querySelector(".machine-detail__totals")!) &
                Node.DOCUMENT_POSITION_FOLLOWING
              ),
          ),
      ).toBe(true);
      for (const [name, param] of [
        [/^Actividades vencidas/, "due=overdue"],
        [/^Próximas a vencer/, "due=upcoming"],
        [/^Tickets abiertos/, "metric=open"],
      ] as const) {
        const indicator = page.getByRole("link", { name });
        const value = Number(await indicator.locator(".ids-kpi__value").textContent());
        await indicator.press("Enter");
        await expect(page).toHaveURL(new RegExp("machineId=" + cumbres.id + "&" + param));
        await ready(page);
        await expect(page.locator("main tbody tr")).toHaveCount(value);
        await page.goBack();
        await expect(page).toHaveURL(record);
        await ready(page);
      }
      await page.getByRole("link", { name: "Volver a Máquinas", exact: true }).click();
      await expect(row).toBeFocused();
      await expect(page).toHaveURL(new RegExp("/machines\\?vista=" + view));
      expect(new URL(page.url()).pathname + new URL(page.url()).search).toBe(list);
      const long = "Purificadora de prueba " + "Norte".repeat(28);
      await page
        .locator("main .machines-grid .ids-card__title, main tbody tr strong")
        .first()
        .evaluate((el, text) => {
          el.textContent = text;
        }, long);
      await reflow(page);
      expect(await seriousViolations(page)).toEqual([]);
    });
  }
});
