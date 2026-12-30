import { measureMaintenanceTabs } from "./measure-tabs";
import { expect, test } from "@playwright/test";
import {
  DEMO_COOKIE,
  defaultDemoState,
  encodeDemoState,
} from "../../../apps/private-web/src/server/demo/state";
import { demoUserId } from "../../../apps/private-web/src/server/demo/fixtures";
import { UI_QUALITY } from "../../visual/review-page";
import { seriousViolations } from "../accessibility/axe";

for (const width of [375, 390, 768, 1280, 1440, 1920]) {
  test.describe(`UXD-16 ${width}`, () => {
    test.use({ viewport: { width, height: 900 } });
    test.beforeEach(async ({ page, context, baseURL }) => {
      await page.clock.setFixedTime(new Date(UI_QUALITY.demoNow));
      await context.addCookies([
        {
          name: DEMO_COOKIE,
          value: encodeDemoState(defaultDemoState()),
          url: baseURL!,
          httpOnly: true,
        },
      ]);
    });
    test("retains overdue activities, filters across views and reveals assignment with Tab", async ({
      page,
    }) => {
      await page.goto("/maintenance?view=list&due=overdue&period=next7days");
      await expect(page.locator("main.maintenance-screen")).toHaveAttribute(
        "data-page-ready",
        "true",
      );
      await expect(page.locator(".maintenance-summary")).toContainText("4 actividades");
      const filters = page.getByRole("button", { name: "Filtros (2)", exact: true });
      if (width < 768) await expect(filters).toBeVisible();
      const firstMachine = page
        .locator(".maintenance-activities-table .maintenance-machine-link")
        .first();
      await firstMachine.focus();
      await page.keyboard.press("Tab");
      await expect(page.getByRole("link", { name: /^Ver frecuencia/ }).first()).toBeFocused();
      await page.keyboard.press("Tab");
      const assign = page.getByRole("link", { name: "Asignar técnico", exact: true }).first();
      await expect(assign).toBeFocused();
      const fits = await assign.evaluate((button) => {
        const region = button.closest(".ids-table__scroll")!.getBoundingClientRect();
        const box = button.getBoundingClientRect();
        const visibleEnds = [
          [box.left + box.width / 2, box.top + 4],
          [box.left + box.width / 2, box.bottom - 4],
        ].every(([x, y]) => button.contains(document.elementFromPoint(x!, y!)));
        return (
          visibleEnds &&
          box.left >= Math.max(0, region.left) - 1 &&
          box.right <= Math.min(innerWidth, region.right) + 1 &&
          box.width >= 44 &&
          box.height >= 44
        );
      });
      expect(
        fits,
        "assignment fully visible inside the scroll region with a complete touch target",
      ).toBe(true);
      // Focusing scrolled the page: tabs half under the fixed bar are not small targets.
      await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
      expect(await seriousViolations(page)).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      await page
        .getByRole("navigation", { name: "Mantenimiento", exact: true })
        .getByRole("link", { name: "Calendario", exact: true })
        .click();
      await expect(page).toHaveURL(/view=calendar/);
      expect(new URL(page.url()).searchParams.get("due")).toBe("overdue");
      expect(new URL(page.url()).searchParams.get("period")).toBe("next7days");
      await expect(page.locator(".maintenance-summary")).toContainText("4 actividades");
      expect(await seriousViolations(page)).toEqual([]);
      await page.getByRole("link", { name: "Lista", exact: true }).click();
      await assign.focus();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(/work-orders\/new\?sourceType=activity&sourceId=/);
    });
    test("searches machines, validates ranges and keeps responsible names in an empty result", async ({
      page,
    }) => {
      await page.goto("/maintenance?view=list");
      await expect(page.locator("main.maintenance-screen")).toHaveAttribute(
        "data-page-ready",
        "true",
      );
      const expand = async () => {
        const toggle = page.getByRole("button", { name: /^Filtros/ });
        if (width < 768) {
          await expect(toggle).toBeVisible();
          await expect(toggle).toBeEnabled();
          if ((await toggle.getAttribute("aria-expanded")) === "false") await toggle.click();
          await expect(toggle).toHaveAttribute("aria-expanded", "true");
        }
        const more = page.getByRole("button", { name: /^Más filtros/u });
        if ((await more.getAttribute("aria-expanded")) === "false") await more.click();
      };
      await expand();
      const machine = page.getByRole("combobox", { name: "Máquina", exact: true });
      await machine.fill("juarez");
      await expect(page.getByRole("option", { name: /Despachadora Juárez/ })).toBeVisible();
      if (width < 768) await measureMaintenanceTabs(page);
      expect(await seriousViolations(page)).toEqual([]);
      await machine.press("ArrowDown");
      await machine.press("Enter");
      await expect(page).toHaveURL(/machineId=c0000000-0000-4000-8000-000000000001/);
      await expect(page.locator(".maintenance-summary")).toContainText("6 actividades");
      await expand();
      await expect(machine).toHaveValue(/Juárez/);
      await page.getByRole("combobox", { name: "Periodo", exact: true }).selectOption("custom");
      await page.getByLabel("Desde", { exact: false }).fill("2026-10-22");
      expect(new URL(page.url()).searchParams.has("from")).toBe(false);
      await page.getByLabel("Hasta", { exact: false }).fill("2026-10-20");
      expect(new URL(page.url()).searchParams.has("from")).toBe(false);
      await expect(page.getByRole("alert", { name: "Revisa el rango de fechas" })).toContainText(
        "igual o posterior",
      );
      await page.getByLabel("Desde", { exact: false }).fill("2026-10-20");
      await expect(page).toHaveURL(/period=custom.*from=2026-10-20.*to=2026-10-20/);
      await expect(page.locator(".maintenance-summary")).toContainText("Sólo las fechas elegidas");
      await page.goto(
        `/maintenance?view=list&state=cancelled&assigneeId=${demoUserId("technician")}`,
      );
      await expect(
        page.getByText("No hay actividades con estos filtros en tu contexto."),
      ).toBeVisible();
      const clear = page.getByRole("button", { name: "Limpiar filtros", exact: true }).last();
      await expect(clear).toBeVisible();
      await expand();
      await expect(page.getByRole("combobox", { name: "Responsable", exact: true })).toHaveValue(
        demoUserId("technician"),
      );
      await expect(page.getByRole("option", { name: "Ana Torres", exact: true })).toHaveCount(1);
      if (width < 768) await measureMaintenanceTabs(page);
      expect(await seriousViolations(page)).toEqual([]);
      await clear.click();
      await expect(page.locator(".maintenance-summary")).toContainText("23 actividades");
    });
  });
}

test("UXD-16 rejects invalid URL dates with an actionable message", async ({
  page,
  context,
  baseURL,
}) => {
  await context.addCookies([
    {
      name: DEMO_COOKIE,
      value: encodeDemoState(defaultDemoState()),
      url: baseURL!,
      httpOnly: true,
    },
  ]);
  await page.goto("/maintenance?view=list&period=custom&from=2026-11-20&to=2026-10-20");
  await expect(page.getByRole("alert", { name: "Revisa el rango de fechas" })).toContainText(
    "igual o posterior",
  );
  await expect(page.getByRole("heading", { name: "Actividades de mantenimiento" })).toBeVisible();
});
