import { expect, test, type Page } from "@playwright/test";
import {
  DEMO_COOKIE,
  defaultDemoState,
  encodeDemoState,
  type DemoState,
} from "../../../apps/private-web/src/server/demo/state";
import { UI_QUALITY, UI_QUALITY_BASES } from "../../visual/review-page";
import { seriousViolations } from "./axe";

async function demo(page: Page, width: number, scenario: Partial<DemoState> = {}) {
  await page.setViewportSize({ width, height: 900 });
  await page.clock.setFixedTime(new Date(UI_QUALITY.demoNow));
  await scenarioCookie(page, scenario);
}
async function scenarioCookie(page: Page, scenario: Partial<DemoState>) {
  await page.context().addCookies([
    {
      name: DEMO_COOKIE,
      value: encodeDemoState({ ...defaultDemoState(), ...scenario }),
      url: UI_QUALITY_BASES.web,
      httpOnly: true,
    },
  ]);
}
const ready = (page: Page) =>
  expect(page.locator("main:visible")).toHaveAttribute("data-page-ready", "true");
const fits = (page: Page) =>
  expect
    .poll(() =>
      page.evaluate(() => {
        if (document.documentElement.scrollWidth <= innerWidth + 1) return [];
        const outside = Array.from(document.querySelectorAll("main *")).filter(
          (el) => el.getBoundingClientRect().right > innerWidth + 1,
        );
        return [
          location.search,
          document.documentElement.scrollWidth,
          ...outside
            .slice(0, 8)
            .map((el) => [el.tagName, el.className, el.getBoundingClientRect().right]),
        ];
      }),
    )
    .toEqual([]);
const longName = "Montserrat Alejandra de la Fuente Villaseñor";
async function checkTicketColumns(page: Page, width: number) {
  const table = page.locator(".uxd-tickets .ids-table");
  await expect(table.getByText("Refrigeración", { exact: true }).first()).toBeVisible();
  // At 768 px the visible fields are paired with labels on cards.
  const problems = await table.evaluate(async (root) => {
    await document.fonts.ready;
    const cards = root.classList.contains("ids-table--blocks");
    const errors: string[] = [];
    const range = document.createRange();
    const checkWords = (label: Element) => {
      const text = label.lastChild!;
      for (const word of text.textContent!.matchAll(/\S+/g)) {
        range.setStart(text, word.index);
        range.setEnd(text, word.index + word[0].length);
        if (range.getClientRects().length !== 1) errors.push(word[0]);
      }
    };
    if (cards) {
      const context = document.createElement("canvas").getContext("2d")!;
      for (const field of root.querySelectorAll("tbody tr:first-child td[data-label]")) {
        const labelWidth = parseFloat(getComputedStyle(field).gridTemplateColumns);
        context.font = getComputedStyle(field, "::before").font;
        for (const word of field.getAttribute("data-label")!.split(" ")) {
          if (context.measureText(word).width > labelWidth) errors.push(word);
        }
      }
    } else root.querySelectorAll("th:not(.ids-table__go)").forEach(checkWords);
    for (const row of root.querySelectorAll("tbody tr")) {
      const branch = row.querySelector('td[data-label="Sucursal"] .ids-table__value')!;
      const system = row.querySelector('td[data-label="Sistema"] .ids-table__value')!;
      const priority = row.querySelector('[data-family="priority"]')!;
      const state = row.querySelector('[data-family="status"]')!;
      for (const label of [branch, system, priority, state]) {
        checkWords(label);
        const cell = label.closest("td")!;
        if (cell.scrollWidth > cell.clientWidth + 1) errors.push(cell.textContent!);
      }
      if (cards) continue;
      const machine = row.querySelector('td[data-label="Máquina"] .ids-table__value')!;
      range.selectNodeContents(machine);
      if (range.getClientRects().length > 2) errors.push(machine.textContent!);
      const priorityBox = priority.getBoundingClientRect();
      const gap = innerWidth >= 1440 ? 24 : 12;
      if (priorityBox.left - system.getBoundingClientRect().right < gap) errors.push("Sistema");
      if (state.getBoundingClientRect().left - priorityBox.right < gap) errors.push("Prioridad");
    }
    return errors;
  });
  expect(problems).toEqual([]);
  if (width >= 1280) {
    const scroll = table.locator(".ids-table__scroll");
    expect(await scroll.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  }
}

for (const width of [320, 360, 375, 768, 1280, 1440, 1920]) {
  test(`UXD-33 · responsable y fecha por teclado a ${width}`, async ({ page }) => {
    await demo(page, width);
    await page.route("**/api/tickets?*", async (route) => {
      const response = await route.fetch();
      const json = await response.json();
      json.items[0].assignedTo = { id: "30000000-0000-4000-8000-000000000001", name: longName };
      json.items[0].systemName = "Electromecánica";
      json.items[1].assignedTo = null;
      json.items[1].workOrderId = null;
      await route.fulfill({ response, json });
    });
    await page.goto("/maintenance/tickets?vista=lista");
    await ready(page);
    const tickets = page.locator(".uxd-tickets tbody");
    await expect(tickets.getByText(longName)).toBeVisible();
    await expect(tickets.getByText("Sin asignar", { exact: true }).first()).toBeVisible();
    await fits(page);
    if (width >= 768) await checkTicketColumns(page, width);
    if (width >= 1280) {
      const rows = tickets.locator("tr");
      const first = rows.first();
      for (const row of [first, rows.nth(1)]) {
        await expect(row.locator("a[data-row-link]")).toHaveCount(1);
        const cell = row.locator("td").nth(8);
        expect((await cell.boundingBox())!.width).toBeGreaterThanOrEqual(150);
        expect(await cell.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
        for (const index of [0, 4, 5, 8, 9]) {
          const left = async (r: typeof first) =>
            (await r.locator("td").nth(index).boundingBox())!.x;
          expect(await left(row)).toBe(await left(first));
        }
      }
    }
    // The standard schedule is still in the future at the fixed demo instant.
    await scenarioCookie(page, { maintenance: "operation" });
    for (const view of ["lista", "bloques"]) {
      await page.goto(`/maintenance/work-orders?view=assigned&vista=${view}`);
      await ready(page);
      const deadline = page
        .locator(".work-order-deadline")
        .filter({ hasText: "Fecha límite superada" })
        .first();
      const summary = deadline.locator("summary");
      await expect(summary).toBeVisible();
      const zone = deadline.getByText(/Ciudad de México/);
      await expect(zone).toBeHidden();
      await summary.press("Enter");
      await expect(zone).toBeVisible();
      await expect(summary.locator("time")).toHaveText(/^\d{1,2} \S+ \d{4}$/);
      await expect(zone).toHaveText(/^\d{2}:\d{2} · Ciudad de México$/);
      await expect(deadline.getByText("Fecha límite superada", { exact: true })).toBeVisible();
      await fits(page);
      await summary.click();
      await expect(zone).toBeHidden();
    }
    await scenarioCookie(page, {});
    await page.goto("/maintenance?view=calendar&limit=1");
    await ready(page);
    await expect(page.locator(".maintenance-summary")).toContainText("23 actividades");
    await expect(page.locator("[data-calendar-day]")).toHaveCount(42);
    expect(
      (await page.locator("[data-calendar-day]").first().boundingBox())!.height,
    ).toBeLessThanOrEqual(64);
    await fits(page);
    if (width === 1280) {
      const period = page.getByRole("combobox", { name: "Periodo", exact: true });
      if (!(await period.isVisible()))
        await page.getByRole("button", { name: /Más filtros/ }).click();
      await period.selectOption("custom");
      const from = page.locator('[name="from"]');
      const to = page.locator('[name="to"]');
      await expect(from).toBeVisible();
      await expect(to).toBeVisible();
      expect((await from.boundingBox())!.y).toBe((await to.boundingBox())!.y);
      await page.evaluate(() => {
        document.body.style.zoom = "2";
      });
      await fits(page);
    }
  });
}
for (const width of [360, 1280]) {
  test(`UXD-33 · vencidas, orden y regreso a la agenda a ${width}`, async ({ page }) => {
    await demo(page, width, { maintenance: "operation" });
    await page.goto("/maintenance?view=list");
    await ready(page);
    await page.getByRole("link", { name: /^Vencidas/ }).click();
    await expect(page).toHaveURL(/due=overdue/);
    await ready(page);
    const rows = page.locator(".maintenance-activities-table tbody tr");
    await expect(rows).toHaveCount(2);
    const critical = rows.filter({ hasText: "Crítica" });
    const link = critical.getByRole("link", { name: "Ver orden OT-000001" });
    await expect(link).toHaveCount(1);
    await expect(critical.getByRole("link", { name: "Asignar técnico" })).toHaveCount(0);
    await expect(critical).toContainText("Ana Torres");
    await critical.getByText("Crítica", { exact: true }).click();
    await page.getByRole("link", { name: "Volver a actividades", exact: true }).click();
    await expect(link).toBeFocused();
    await expect(page).toHaveURL(/due=overdue/);
    await page
      .locator("main:visible")
      .getByRole("link", { name: "Calendario", exact: true })
      .click();
    await ready(page);
    const day = page
      .locator("[data-calendar-day]")
      .and(page.getByRole("button", { name: /incluye críticas/ }))
      .first();
    await day.click();
    await page.getByRole("button", { name: "Semana", exact: true }).click();
    await link.press("Enter");
    await page.getByRole("link", { name: "Volver al calendario", exact: true }).click();
    await expect(link).toBeFocused();
    await expect(day).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("[data-calendar-day]")).toHaveCount(7);
    expect(Object.fromEntries(new URL(page.url()).searchParams)).toMatchObject({
      view: "calendar",
      escala: "week",
      due: "overdue",
    });
    await page.evaluate(() => scrollTo(0, 0));
    expect(await seriousViolations(page)).toEqual([]);
  });
  test(`UXD-33 · regreso a la asignación y a la máquina de origen a ${width}`, async ({ page }) => {
    await demo(page, width);
    await page.goto("/maintenance?view=list&due=overdue&limit=2");
    await ready(page);
    for (const name of [/^Asignar técnico$/, /^Ver frecuencia/]) {
      const link = page.getByRole("link", { name }).first();
      await fits(page);
      await link.press("Enter");
      await page.getByRole("link", { name: "Volver a actividades", exact: true }).click();
      await expect(link).toBeFocused();
      expect(Object.fromEntries(new URL(page.url()).searchParams)).toMatchObject({
        view: "list",
        due: "overdue",
        limit: "2",
      });
    }
  });
}
