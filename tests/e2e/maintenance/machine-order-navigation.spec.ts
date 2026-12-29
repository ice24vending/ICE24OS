import { expect, test } from "@playwright/test";
import {
  DEMO_COOKIE,
  defaultDemoState,
  encodeDemoState,
} from "../../../apps/private-web/src/server/demo/state";
import { seriousViolations } from "../accessibility/axe";

for (const width of [375, 1440])
  test.describe(`machine and order navigation ${width}`, () => {
    test.use({ viewport: { width, height: 900 } });
    test.beforeEach(async ({ context, baseURL, page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await context.addCookies([
        {
          name: DEMO_COOKIE,
          value: encodeDemoState(defaultDemoState()),
          url: baseURL!,
          httpOnly: true,
        },
      ]);
    });
    for (const persona of ["owner", "admin", "technician", "readonly"] as const)
      test(`maintenance machine links and invalid selection for ${persona}`, async ({
        page,
        context,
        baseURL,
      }) => {
        await context.addCookies([
          {
            name: DEMO_COOKIE,
            value: encodeDemoState({ ...defaultDemoState(), persona }),
            url: baseURL!,
            httpOnly: true,
          },
        ]);
        async function openRecord(link: ReturnType<typeof page.locator>) {
          const href = await link.getAttribute("href");
          await link.click();
          await expect(page).toHaveURL(new RegExp(href!.replace("?", "\\?")));
          const record = page.locator("main h1");
          await expect(record).toBeFocused();
          await expect.poll(async () => (await record.boundingBox())!.y).toBeLessThan(350);
          await expect(
            page.locator('a[href="/machines"][aria-current="page"]').first(),
          ).toBeAttached();
          expect(await seriousViolations(page)).toEqual([]);
        }
        await page.goto("/maintenance?view=list");
        await openRecord(page.locator(".maintenance-machine-link").first());
        for (const view of ["Mes", "Semana", "Día"]) {
          await page.goto("/maintenance?view=calendar");
          // Choose a day with data before switching views, including narrow mobile calendars.
          await page
            .getByRole("button", { name: /, [1-9]\d* actividad(?:es)?/ })
            .first()
            .click();
          await page.getByRole("button", { name: view, exact: true }).click();
          await openRecord(
            page
              .getByRole("region", { name: "Actividades del día" })
              .locator(".maintenance-machine-link")
              .first(),
          );
        }
        for (const value of ["invalid", "c0000000-0000-4000-8000-000000000001&machineId=invalid"]) {
          await page.goto(`/machines?machineId=${value}`);
          await expect(page.getByRole("table", { name: "Máquinas", exact: true })).toBeVisible();
          await expect(page.locator(".machine-record")).toHaveCount(0);
          // Next keeps an empty route announcer with role=alert outside the main landmark.
          await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
        }
      });
    test("machine selection focuses its record, distinct tabs and preselected report", async ({
      page,
    }, testInfo) => {
      await page.goto("/machines");
      await page.locator("main a[data-row-link]").first().click();
      const record = page.getByRole("main");
      await expect(record.locator("h1")).toBeFocused();
      await expect(record.getByRole("tab")).toHaveText([
        "Resumen",
        "Componentes",
        "Frecuencias y alertas",
        "Calendario",
        "Historial",
      ]);
      await testInfo.attach(`machine-record-${width}`, {
        body: await record.screenshot({ caret: "initial" }),
        contentType: "image/png",
      });
      const report = record.getByRole("link", { name: "Reportar falla", exact: true });
      const machineId = new URL(
        (await report.getAttribute("href"))!,
        "http://localhost",
      ).searchParams.get("machineId");
      await report.click();
      await expect(page.locator('input[type="hidden"][name="machineId"]')).toHaveValue(machineId!);
      await expect(page.getByRole("combobox", { name: "Máquina", exact: true })).toHaveValue(
        /ICE24/,
      );
      await expect(
        page.getByRole("heading", { name: "Reportar una falla", exact: true }),
      ).toBeVisible();
    });
    test("filters update URL and results; order origin provides a verified return route", async ({
      page,
    }) => {
      async function openFilters() {
        const form = page.getByRole("form", { name: "Filtrar órdenes" });
        if (width < 768) {
          const toggle = page.getByRole("button", { name: /^Filtros/ });
          await expect(toggle).toBeEnabled();
          if ((await toggle.getAttribute("aria-expanded")) === "false") await toggle.click();
          await expect(toggle).toHaveAttribute("aria-expanded", "true");
        }
        await expect(form).toBeVisible();
      }
      await page.goto("/maintenance/work-orders");
      await openFilters();
      await page.getByLabel("Alcance de órdenes", { exact: true }).selectOption("assigned");
      await page.getByLabel("Estado", { exact: true }).selectOption("completed");
      await expect(page).toHaveURL(/state=completed/);
      const rows = page.getByRole("region", { name: "Órdenes de trabajo" });
      await expect(rows.locator(".ids-table__row--linked").first()).toBeVisible();
      await expect(rows.locator(".ids-tag").filter({ hasText: "Completado" })).toHaveCount(
        await rows.locator(".ids-table__row--linked").count(),
      );
      await openFilters();
      const machine = await page
        .getByLabel("Máquina", { exact: true })
        .locator("option")
        .nth(2)
        .getAttribute("value");
      await page.getByLabel("Máquina", { exact: true }).selectOption(machine!);
      await expect(page).toHaveURL(new RegExp(`machineId=${machine}`));
      await expect(rows.locator(".ids-table__row--linked")).toHaveCount(1);
      await openFilters();
      await page.getByRole("button", { name: "Más filtros", exact: true }).click();
      const technician = await page
        .getByLabel("Responsable", { exact: true })
        .locator("option")
        .nth(1)
        .getAttribute("value");
      await page.getByLabel("Responsable", { exact: true }).selectOption(technician!);
      await expect(page).toHaveURL(new RegExp(`assigneeId=${technician}`));
      await expect(rows.locator(".ids-table__row--linked")).toHaveCount(1);
      await openFilters();
      await page.getByLabel("Alcance de órdenes", { exact: true }).selectOption("pending");
      await expect(page).toHaveURL(/view=pending/);
      await expect(
        page.getByText("No hay órdenes con estos filtros en tu contexto."),
      ).toBeVisible();
      await page.getByRole("button", { name: "Limpiar filtros" }).click();
      await expect(page.getByRole("button", { name: /^Quitar Estado:/ })).toHaveCount(0);
      await expect(page.getByRole("button", { name: /^Quitar Máquina:/ })).toHaveCount(0);
      expect(new URL(page.url()).searchParams.get("vista")).toBe("lista");
      expect(new URL(page.url()).searchParams.get("view")).toBe("pending");
      await page.getByRole("link", { name: /^(?:Ver orden )?OT-000001$/ }).click();
      await page.getByRole("link", { name: "Ver ticket TKT-000001", exact: true }).click();
      await expect(page.locator('.ids-navigation-tabs [aria-current="page"]')).toHaveText(
        "Tickets",
      );
      await expect(
        page.getByRole("link", { name: "Volver a la orden", exact: true }),
      ).toHaveAttribute(
        "href",
        /\/maintenance\/work-orders\/10000000-0000-4000-8000-0000000007d0\?desde=/,
      );
      // UXD-20: below 768 px the crumbs give way to the single «Volver a …» link.
      if (width >= 768)
        await expect(
          page
            .getByRole("navigation", { name: "Ruta de navegación" })
            .locator('[aria-current="page"]'),
        ).toHaveText("TKT-000001");
      else
        await expect(
          page.getByRole("link", { name: "Volver a la orden", exact: true }),
        ).toBeVisible();
      await page.getByRole("link", { name: "Volver a la orden", exact: true }).click();
      await expect(page.locator('.ids-navigation-tabs [aria-current="page"]')).toHaveText(
        "Órdenes",
      );
      await expect(
        page.getByRole("heading", { name: "Detalle de la orden", exact: true }),
      ).toBeVisible();
      await expect(page.locator("main:visible .ids-page-header")).toContainText("OT-000001");
      await page.evaluate(() => window.scrollTo(0, 0));
      expect(await seriousViolations(page)).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      await page.goto(
        "/maintenance/tickets/70000000-0000-4000-8000-000000000384?fromOrder=10000000-0000-4000-8000-0000000007da",
      );
      await expect(
        page.getByRole("heading", { name: "Detalle del ticket", exact: true }),
      ).toBeVisible();
      await expect(page.getByText(/Reporte origen de OT-/)).toHaveCount(0);
    });
  });
