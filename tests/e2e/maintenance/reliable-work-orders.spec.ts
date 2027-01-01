import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  DEMO_COOKIE,
  defaultDemoState,
  encodeDemoState,
  type DemoState,
} from "../../../apps/private-web/src/server/demo/state";
import { UI_QUALITY } from "../../visual/review-page";
import { seriousViolations } from "../accessibility/axe";

const machineId = "c0000000-0000-4000-8000-000000000001";
const orderLinks = (page: Page) =>
  page.locator('.work-order-list a[href^="/maintenance/work-orders/"]');
const orderIds = async (page: Page) =>
  orderLinks(page).evaluateAll((links) =>
    links.map((link) => new URL((link as HTMLAnchorElement).href).pathname),
  );
const orderLink = (scope: Page | Locator, folio: string) =>
  scope.getByRole("link", { name: new RegExp(`^(?:Ver orden )?${folio}$`) });
async function ready(page: Page, title = "Órdenes de trabajo · ICE24 OS") {
  await expect(
    page.locator('main:visible[data-work-orders-ready="true"][data-page-ready="true"]'),
  ).toBeVisible();
  await expect(page.locator("main:visible")).toHaveCount(1);
  await expect(page).toHaveTitle(title);
}
async function setDemo(page: Page, state: Partial<DemoState> = {}) {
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
async function expandFilters(page: Page, width: number) {
  if (width >= 768) return;
  const toggle = page.getByRole("button", { name: /^Filtros/ });
  if ((await toggle.getAttribute("aria-expanded")) === "false") await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
}

for (const width of [375, 390, 768, 1280, 1440, 1920]) {
  test.describe(`UXD-17 ${width}`, () => {
    test.use({ viewport: { width, height: 900 } });
    test.beforeEach(async ({ page }) => setDemo(page));

    test("applies filters immediately and preserves focus and the chosen view", async ({
      page,
    }) => {
      await page.goto(`/maintenance/work-orders?view=assigned&machineId=${machineId}&vista=lista`);
      await ready(page);
      const filters = page.getByRole("form", { name: "Filtrar órdenes" });
      const toggle = page.getByRole("button", { name: /^Filtros/ });
      if (width < 768) {
        await expect(toggle).toHaveAttribute("aria-expanded", "false");
        await expect(toggle).toHaveText(/\([1-9]\d*\)/);
        await expect(filters).toBeHidden();
      } else {
        await expect(toggle).toBeHidden();
        await expect(filters).toBeVisible();
      }
      await expect(
        page.getByRole("button", { name: /Quitar Máquina: ICE24-MTY-0001/ }),
      ).toBeVisible();
      await expandFilters(page, width);
      const state = page.getByRole("combobox", { name: "Estado", exact: true });
      await state.focus();
      await state.selectOption("completed");
      await expect(page).toHaveURL(/state=completed/);
      await expect(page.getByRole("button", { name: "Quitar Estado: Completado" })).toBeVisible();
      await expect(state).toBeFocused();
      if (width < 768) await expect(toggle).toHaveAttribute("aria-expanded", "true");
      await page.getByRole("radio", { name: "Tablero", exact: true }).check();
      await expect(page).toHaveURL(/vista=bloques/);
      await expect(page.getByRole("combobox", { name: "Estado", exact: true })).toHaveValue(
        "completed",
      );
      expect(new URL(page.url()).searchParams.get("state")).toBe("completed");
      await page.getByRole("radio", { name: "Lista", exact: true }).check();
      await expect(page).toHaveURL(/vista=lista/);
      await ready(page);
      await expect(page.locator(".work-order-count")).toHaveText(
        "Mostrando 1 de 1 orden cargada en esta página.",
      );
      await expect(page.getByRole("region", { name: /^Cierre conforme ·/ })).toContainText(
        "Completado",
      );

      const list = page.getByRole("radio", { name: "Lista", exact: true });
      const board = page.getByRole("radio", { name: "Tablero", exact: true });
      await list.focus();
      await list.press("ArrowRight");
      await expect(board).toBeChecked();
      await expect(board).toBeFocused();
      await expect(page).toHaveURL(/vista=bloques/);
      // Click the far end of the visible label, outside the radio itself.
      const listLabel = page.locator(".ids-view-switcher label").filter({ hasText: "Lista" });
      const box = await listLabel.boundingBox();
      expect(box!.height).toBeGreaterThanOrEqual(44);
      expect(box!.width).toBeGreaterThanOrEqual(44);
      expect(box!.width).toBeLessThan(240);
      await listLabel.click({ position: { x: box!.width - 3, y: box!.height / 2 } });
      await expect(list).toBeChecked();
      await board.check();
      await expect(page).toHaveURL(/vista=bloques/);
      await expandFilters(page, width);
      await page.getByRole("combobox", { name: "Estado", exact: true }).selectOption("corrected");
      await expect(page).toHaveURL(/state=corrected/);
      await ready(page);
      expect(new URL(page.url()).searchParams.get("vista")).toBe("bloques");
      await expect(board).toBeChecked();
      await page.getByRole("button", { name: "Limpiar filtros", exact: true }).click();
      await expect(page).toHaveURL(
        (url) => !url.searchParams.has("state") && !url.searchParams.has("machineId"),
      );
      await expect(page.getByRole("button", { name: /^Quitar Estado:/ })).toHaveCount(0);
      await ready(page);
      expect(new URL(page.url()).searchParams.get("vista")).toBe("bloques");
      expect(new URL(page.url()).searchParams.has("state")).toBe(false);
      expect(new URL(page.url()).searchParams.get("view")).toBe("assigned");
      await expect(board).toBeChecked();
      expect(await seriousViolations(page)).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
    });

    test("shows real follow-up states and the reviewed fixture in both views, with cancellations separate", async ({
      page,
    }) => {
      await setDemo(page, { maintenance: "operation" });
      await page.goto("/maintenance/work-orders?view=assigned&vista=lista");
      await ready(page);
      const followup = page.getByRole("region", { name: /^Con seguimiento ·/ });
      const conforming = page.getByRole("region", { name: /^Cierre conforme ·/ });
      const corrections = page.getByRole("region", { name: /^Correcciones registradas ·/ });
      const pending = page.getByRole("region", { name: /^Pendientes de iniciar ·/ });
      for (const state of ["Con observaciones", "No conforme"])
        await expect(followup.getByText(state, { exact: true }).first()).toBeVisible();
      await expect(conforming.getByText("Completado", { exact: true }).first()).toBeVisible();
      await expect(conforming).not.toContainText("No conforme");
      await expect(corrections.getByText("Corregido", { exact: true })).toBeVisible();
      await expect(orderLink(conforming, "OT-000005")).toBeVisible();
      const cancelled = page.getByRole("button", { name: "Anuladas · 1 orden", exact: true });
      await expect(cancelled).toHaveAttribute("aria-expanded", "false");
      await expect(orderLink(page, "OT-000007")).toHaveCount(0);
      await expect(page.locator(".work-order-count")).toHaveText(
        "Mostrando 11 de 12 órdenes cargadas en esta página.",
      );
      await cancelled.click();
      await expect(cancelled).toHaveAttribute("aria-expanded", "true");
      await expect(page).toHaveURL(/[?&]anuladas=1(?:&|$)/);
      await expect(page.locator(".work-order-count")).toHaveText(
        "Mostrando 12 de 12 órdenes cargadas en esta página.",
      );
      const listIds = await orderIds(page);
      expect(listIds).toHaveLength(12);
      const tags = page.locator('.work-order-table .ids-tag[data-family="status"]');
      await expect(tags).toHaveCount(listIds.length);
      // "Con" may wrap onto its own line, but "observaciones" must stay together.
      const splitWords = await tags.evaluateAll(async (labels) => {
        await document.fonts.ready;
        const range = document.createRange();
        const split: string[] = [];
        for (const label of labels) {
          const text = label.lastChild!;
          for (const word of text.textContent!.matchAll(/\S+/g)) {
            range.setStart(text, word.index);
            range.setEnd(text, word.index + word[0].length);
            if (range.getClientRects().length !== 1) split.push(word[0]);
          }
        }
        return split;
      });
      expect(splitWords).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      await page.getByRole("radio", { name: "Tablero", exact: true }).check();
      await expect(page).toHaveURL(/vista=bloques/);
      expect(await orderIds(page)).toEqual(listIds);
      await expect(cancelled).toHaveAttribute("aria-expanded", "true");
      await cancelled.click();
      await expect(cancelled).toHaveAttribute("aria-expanded", "false");
      await expect(page).toHaveURL(/[?&]anuladas=0(?:&|$)/);
      await ready(page);
      await expect(page).toHaveTitle("Órdenes de trabajo · ICE24 OS");
      expect(await seriousViolations(page)).toEqual([]);

      const lane = page.getByRole("region", { name: "Carril del tablero de órdenes", exact: true });
      const geometry = await lane.evaluate((element) => {
        const columns = Array.from(element.querySelectorAll(".work-order-board__column"));
        const box = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        const right = box.left + element.clientLeft + element.clientWidth;
        return {
          overflow: element.scrollWidth > element.clientWidth,
          verticalOverflow: element.scrollHeight > element.clientHeight,
          height: box.height,
          availableHeight:
            innerHeight -
            (parseFloat(style.getPropertyValue("--shell-sticky-start")) || 0) -
            (parseFloat(style.getPropertyValue("--shell-sticky-end")) || 0),
          continuationVisible: columns.some((column) => {
            const columnBox = column.getBoundingClientRect();
            return columnBox.left < right - 8 && columnBox.right > right + 8;
          }),
          widths: columns.map((column) => column.getBoundingClientRect().width),
          tops: columns.map((column) => column.getBoundingClientRect().top),
          documentFits: document.documentElement.scrollWidth <= innerWidth,
        };
      });
      // Mobile stacks groups. Intermediate widths retain keyboard scrolling.
      expect(geometry.overflow).toBe(width >= 768 && width < 1920);
      expect(geometry.verticalOverflow).toBe(true);
      expect(geometry.height).toBeLessThan(geometry.availableHeight);
      expect(geometry.continuationVisible).toBe(width >= 768 && width < 1920);
      expect(geometry.documentFits).toBe(true);
      expect(Math.min(...geometry.widths)).toBeGreaterThanOrEqual(280);
      if (width < 768)
        expect(geometry.tops.every((top, i) => !i || top > geometry.tops[i - 1]!)).toBe(true);
      else expect(Math.max(...geometry.tops) - Math.min(...geometry.tops)).toBeLessThan(2);
      await lane.focus();
      await page.keyboard.press("ArrowRight");
      if (geometry.overflow)
        await expect.poll(() => lane.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0);
      else await expect.poll(() => lane.evaluate((element) => element.scrollLeft)).toBe(0);
      await lane.evaluate((element) => {
        element.scrollLeft = 0;
      });
      await lane.focus();
      const reviewed = orderLink(conforming, "OT-000005");
      for (
        let step = 0;
        step < 40 && !(await reviewed.evaluate((link) => link === document.activeElement));
        step++
      )
        await page.keyboard.press("Tab");
      await expect(reviewed).toBeFocused();
      const firstLinkVisibility = await reviewed.evaluate((link) => {
        const box = link.getBoundingClientRect();
        const lane = link.closest(".work-order-board-lane")!;
        const region = lane.getBoundingClientRect();
        const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
        return {
          link: box.toJSON(),
          lane: region.toJSON(),
          clientHeight: lane.clientHeight,
          clientWidth: lane.clientWidth,
          scrollTop: lane.scrollTop,
          scrollLeft: lane.scrollLeft,
          windowScrollY: scrollY,
          viewportHeight: innerHeight,
          stickyStart: getComputedStyle(lane).getPropertyValue("--shell-sticky-start"),
          hit: hit?.outerHTML.slice(0, 500) ?? null,
          fitsHorizontally: box.left >= region.left && box.right <= region.right,
          fitsVertically:
            box.top >= region.top + lane.clientTop &&
            box.bottom <= region.top + lane.clientTop + lane.clientHeight,
          hasTouchTarget: box.width >= 44 && box.height >= 44,
          hitIsLink: link.contains(hit),
        };
      });
      expect(
        firstLinkVisibility.fitsHorizontally &&
          firstLinkVisibility.fitsVertically &&
          firstLinkVisibility.hasTouchTarget &&
          firstLinkVisibility.hitIsLink,
        JSON.stringify(firstLinkVisibility, null, 2),
      ).toBe(true);
      // The longest stage scrolls inside the bounded lane; keyboard navigation reveals its link.
      await lane.focus();
      const lastFollowup = pending.getByRole("link").last();
      for (
        let step = 0;
        step < 40 && !(await lastFollowup.evaluate((link) => link === document.activeElement));
        step++
      )
        await page.keyboard.press("Tab");
      await expect(lastFollowup).toBeFocused();
      expect(await lane.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
      expect(
        await lastFollowup.evaluate((link) => {
          const box = link.getBoundingClientRect();
          const region = link.closest(".work-order-board-lane")!;
          const bounds = region.getBoundingClientRect();
          return (
            box.top >= bounds.top + region.clientTop &&
            box.bottom <= bounds.top + region.clientTop + region.clientHeight &&
            box.left >= bounds.left + region.clientLeft &&
            box.right <= bounds.left + region.clientLeft + region.clientWidth &&
            link.contains(
              document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2),
            )
          );
        }),
      ).toBe(true);
      await reviewed.focus();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      await reviewed.press("Enter");
      await ready(page, "Orden de trabajo · ICE24 OS");
      await expect(
        page.getByText(
          "Ejecución revisada: evidencia y resultado conformes. No requiere corrección.",
        ),
      ).toBeVisible();
      await page.getByRole("link", { name: "Revisar y corregir", exact: true }).click();
      await expect(page.getByRole("heading", { name: "Revisiones", exact: true })).toBeVisible();
      await expect(
        page.getByText(
          "Ejecución revisada: evidencia y resultado conformes. No requiere corrección.",
        ),
      ).toBeVisible();
    });
  });
}

test("UXD-17 counts the loaded page, preserves pagination filters and keeps a zero-result exit", async ({
  page,
}) => {
  await setDemo(page);
  await page.goto(
    `/maintenance/work-orders?view=assigned&machineId=${machineId}&limit=4&vista=bloques`,
  );
  await ready(page);
  await expect(page.locator(".work-order-count")).toHaveText(
    "Mostrando 4 de 4 órdenes cargadas en esta página; hay más páginas.",
  );
  const firstPage = await orderIds(page);
  await page.getByRole("link", { name: "Siguiente página", exact: true }).click();
  await ready(page);
  const query = new URL(page.url()).searchParams;
  expect(query.get("machineId")).toBe(machineId);
  expect(query.get("vista")).toBe("bloques");
  expect(query.get("limit")).toBe("4");
  expect(query.has("cursor")).toBe(true);
  expect((await orderIds(page)).some((id) => firstPage.includes(id))).toBe(false);
  await expect(page.locator(".work-order-count")).toHaveText(
    "Mostrando 4 de 4 órdenes cargadas en esta página; hay más páginas.",
  );
  await page.goto("/maintenance/work-orders?view=assigned&vista=lista");
  await ready(page);
  await expect(page.locator(".work-order-count")).toHaveText(
    "Mostrando 20 de 72 órdenes cargadas en esta página.",
  );
  await page.getByRole("button", { name: "Cargar más órdenes", exact: true }).click();
  await expect(page.locator(".work-order-count")).toHaveText(
    "Mostrando 40 de 72 órdenes cargadas en esta página.",
  );
  await page.goto("/maintenance/work-orders?view=pending&state=completed&vista=bloques");
  await ready(page);
  await expect(page.locator(".work-order-count")).toHaveText(
    "Mostrando 0 de 0 órdenes cargadas en esta página.",
  );
  await expect(page.getByRole("button", { name: "Limpiar filtros", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Siguiente página", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Limpiar filtros", exact: true }).click();
  await expect(page.getByRole("button", { name: /^Quitar Estado:/ })).toHaveCount(0);
  await ready(page);
  await expect(page.getByRole("radio", { name: "Tablero", exact: true })).toBeChecked();
  await expect(page.getByRole("region", { name: /^Pendientes de iniciar · / })).toContainText(
    "OT-000002",
  );
});
