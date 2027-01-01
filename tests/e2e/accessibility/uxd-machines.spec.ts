import { sectionOption } from "../../visual/section-option";
import { join } from "node:path";

import { expect, test, type Page } from "@playwright/test";
import {
  UI_QUALITY,
  UI_QUALITY_BASES,
  useReviewState,
  openReviewState,
} from "../../visual/review-page";
import { REVIEW_ROUTES, type ReviewState } from "../../visual/ux-review.routes";
import { DEMO_ACCOUNTS } from "../../../apps/private-web/src/server/demo/fixtures";
import { seriousViolations } from "./axe";
const route = REVIEW_ROUTES.find((item) => item.id === "maquinas")!;
const machines = DEMO_ACCOUNTS.polar.machines;
async function open(page: Page, path = "/machines", state: ReviewState = route.states[0]!) {
  await page.clock.setFixedTime(new Date(UI_QUALITY.demoNow));
  await useReviewState(page.context(), route, state, UI_QUALITY_BASES.web);
  await page.goto(path);
  await expect(page.locator("main#main-content")).toHaveAttribute("data-page-ready", "true");
}
test.describe("UXD-03 · Máquinas", () => {
  for (const size of [
    { width: 375, zoom: 1 },
    { width: 1280, zoom: 2 },
    { width: 1440, zoom: 1 },
  ])
    for (const view of ["lista", "bloques"])
      test(`${view} accesible a ${size.width} y zoom ${size.zoom}`, async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: 900 });
        await open(page, `/machines?vista=${view}`);
        if (size.zoom === 2)
          await page.evaluate(() => {
            document.documentElement.style.zoom = "2";
          });
        await expect(page).toHaveTitle("Máquinas · ICE24 OS");
        await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
        await expect(page.locator("main:visible")).toHaveCount(1);
        await expect
          .poll(() =>
            page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
          )
          .toBe(true);
        expect(await seriousViolations(page)).toEqual([]);
        const link = page.locator("main a[data-row-link]").first();
        await link.focus();
        expect(await link.evaluate((el) => getComputedStyle(el).outlineStyle)).not.toBe("none");
        await expect(link).toHaveAttribute("href", /^\/machines\/[0-9a-f-]+\?desde=%2Fmachines/);
        if (size.width === 375) {
          const small = await page
            .locator(
              "main button:visible, main input:not([type=radio]):visible, main select:visible, main a:visible",
            )
            .evaluateAll((elements) =>
              elements
                .filter((el) => el.getBoundingClientRect().height < 44)
                .map((el) => el.textContent),
            );
          expect(small).toEqual([]);
        }
      });
  test("B: «Lista» is a table at 1280 and 1440; narrower it says it is compact and keeps sorting", async ({
    page,
  }) => {
    for (const width of [1280, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await open(page, "/machines?vista=lista");
      await expect(page.locator(".machines-table .ids-table")).not.toHaveClass(/ids-table--blocks/);
      await expect(page.locator(".compact-list-note")).toHaveCount(0);
      // Five data columns plus the row destination (›, UXD-20).
      await expect(page.getByRole("columnheader")).toHaveCount(6);
      // Whole words in headers and cells («mantenimiento», not «mantenimien-to»); folios may
      // break at their hyphens. Status tags stay inside their column.
      const layout = await page.locator(".machines-table table").evaluate((table) => {
        const split: string[] = [];
        const walker = document.createTreeWalker(table, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode())
          for (const match of (node.textContent ?? "").matchAll(/[^\s-]+/gu)) {
            const range = document.createRange();
            range.setStart(node, match.index);
            range.setEnd(node, match.index + match[0].length);
            const lines = new Set([...range.getClientRects()].map((rect) => Math.round(rect.top)));
            if (lines.size > 1) split.push(match[0]);
          }
        const spilled = [...table.querySelectorAll("td .ids-tag")]
          .filter((tag) => {
            const cell = tag.closest("td")!.getBoundingClientRect();
            return tag.getBoundingClientRect().right > cell.right + 0.5;
          })
          .map((tag) => tag.textContent)
          // Folios too: main drew «ICE24-MTY-0001» over the name column (UXD-26).
          .concat(
            [...table.querySelectorAll(".machine-folio")]
              .filter((cell) => {
                const text = document.createRange();
                text.selectNodeContents(cell);
                return (
                  text.getBoundingClientRect().right >
                  cell.closest("td")!.getBoundingClientRect().right
                );
              })
              .map((cell) => cell.textContent),
          );
        for (const row of table.querySelectorAll("tbody tr")) {
          const arrow = row.querySelector(".ids-table__chevron")!.getBoundingClientRect();
          const cell = row.querySelector("td:nth-child(5)")!;
          const content = document.createRange();
          content.selectNodeContents(cell);
          const box = cell.getBoundingClientRect();
          const label = content.getBoundingClientRect();
          if (Math.abs(label.x + label.width / 2 - box.x - box.width / 2) > 1)
            spilled.push("tickets");
          if (row.getBoundingClientRect().right - arrow.right < 12) spilled.push("detail");
        }
        return { split, spilled };
      });
      expect(layout, `${width} px`).toEqual({ split: [], spilled: [] });
    }
    // Same session, resized: the stored preference stays «Lista» and ordering stays reachable.
    await page.setViewportSize({ width: 768, height: 900 });
    await expect(page.locator(".machines-table .ids-table")).toHaveClass(/ids-table--blocks/);
    await expect(page.locator(".compact-list-note")).toBeVisible();
    await expect(page.getByRole("radio", { name: "Tabla" })).toBeChecked();
    const sort = page.getByRole("combobox", { name: "Ordenar por" });
    await sort.selectOption("next");
    await expect(page).toHaveURL(/orden=next/);
    await page.setViewportSize({ width: 1280, height: 900 });
    await expect(page.locator(".machines-table .ids-table")).not.toHaveClass(/ids-table--blocks/);
    await expect(page.getByRole("columnheader", { name: /Próximo mantenimiento/ })).toHaveAttribute(
      "aria-sort",
      "ascending",
    );
  });
  test("combines filters, sorts every column and announces changes only once", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page);
    for (const column of [
      "Nombre / folio",
      "Sucursal",
      "Estado operativo",
      "Próximo mantenimiento",
      "Tickets abiertos",
    ]) {
      const header = page
        .getByRole("columnheader")
        .filter({ has: page.getByRole("button", { name: new RegExp(column) }) });
      await header.getByRole("button").click();
      await expect(header).toHaveAttribute("aria-sort", /ascending|descending/);
    }
    await page.getByRole("searchbox", { name: "Buscar máquinas" }).fill("juarez");
    await expect(page).toHaveURL(/q=juarez/);
    await page
      .getByRole("combobox", { name: "Sucursal", exact: true })
      .selectOption(machines[0]!.branchId);
    await expect(page).toHaveURL(/sucursalFiltro=/);
    await page
      .getByRole("combobox", { name: "Estado operativo", exact: true })
      .selectOption("available");
    await expect(page).toHaveURL(/estado=available/);
    await expect(page.locator("main a[data-row-link]")).toHaveCount(1);
    const announcement = page.getByRole("status", { name: "Cambio de vista" });
    await expect(announcement).toBeEmpty();
    await page.getByRole("radio", { name: "Tarjetas", exact: true }).check();
    await expect(page).toHaveURL(/vista=bloques/);
    await expect(announcement).toHaveText("Vista de tarjetas.");
    await expect(page.getByText("Vista de tarjetas.", { exact: true })).toHaveCount(1);
    await expect(
      page.getByRole("link", { name: `Ver máquina ${machines[0]!.name}`, exact: true }),
    ).toBeVisible();
    await page.reload();
    await expect(page.getByRole("radio", { name: "Tarjetas", exact: true })).toBeChecked();
    await expect(announcement).toBeEmpty();
    await page.getByRole("radio", { name: "Tabla", exact: true }).check();
    await expect(announcement).toHaveText("Vista de tabla.");
    await expect(page.locator(".machine-record")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Ver / editar" })).toHaveCount(0);
  });
  for (const persona of ["owner", "admin", "technician", "readonly"] as const)
    test(`preserves scope, request access and legacy record for ${persona}`, async ({ page }) => {
      await open(page, "/machines", { id: persona, label: persona, demo: { persona } });
      const allowed = machines.filter(
        (row) => ["owner", "readonly"].includes(persona) || row.branchId === machines[0]!.branchId,
      );
      await expect(page.locator("main a[data-row-link]")).toHaveCount(allowed.length);
      await expect(page.getByRole("button", { name: "Ver / editar" })).toHaveCount(0);
      if (persona === "admin" || persona === "technician")
        await expect(
          page.getByRole("main").getByRole("option", { name: "Cumbres", exact: true }),
        ).toHaveCount(0);
      await sectionOption(page, "Solicitudes").click();
      await expect(page.getByRole("heading", { name: "Solicitudes", exact: true })).toBeVisible();
      if (persona !== "owner")
        await expect(page.getByRole("button", { name: /Guardar|Enviar a revisión/ })).toHaveCount(
          0,
        );
      await sectionOption(page, "Máquinas").click();
      await expect(page.locator("main a[data-row-link]")).toHaveCount(allowed.length);
      await page.goto(`/machines?machineId=${machines[0]!.id}`);
      await expect(page.locator("main h1")).toBeFocused();
      await expect(page.getByRole("tablist", { name: "Secciones de la máquina" })).toBeVisible();
    });
  for (const state of route.states.filter((state) =>
    ["carga", "vacio", "error", "offline", "lectura"].includes(state.id),
  ))
    test(`distinguishes ${state.label}`, async ({ page }) => {
      await page.clock.setFixedTime(new Date(UI_QUALITY.demoNow));
      await useReviewState(page.context(), route, state, UI_QUALITY_BASES.web);
      const { problems } = await openReviewState(page, route, state, UI_QUALITY_BASES);
      expect(problems).toEqual([]);
      expect(await seriousViolations(page)).toEqual([]);
      if (state.id === "carga")
        await expect(page.locator("main:visible")).toHaveAttribute("data-page-ready", "false");
      if (state.id === "error")
        await expect(page.getByText("c0ffee00-0000-4000-8000-0000000003e7")).toBeVisible();
      if (["carga", "error", "offline"].includes(state.id))
        await expect(page.getByText("Sin máquinas", { exact: true })).toHaveCount(0);
      if (state.id === "vacio")
        await expect(page.getByText("Sin máquinas", { exact: true })).toBeVisible();
    });
});

/** UXD-20 pilot: filter → open the record → act → come back with the context intact. */
test.describe("UXD-20 · Máquinas → ficha → volver", () => {
  const listState = () => new URL(location.href).pathname + new URL(location.href).search;
  for (const { width, height, view, zoom } of [
    { width: 1440, height: 560, view: "lista", zoom: 1 },
    { width: 1280, height: 600, view: "bloques", zoom: 1 },
    { width: 1280, height: 700, view: "lista", zoom: 2 },
    { width: 375, height: 640, view: "lista", zoom: 1 },
    { width: 375, height: 640, view: "bloques", zoom: 1 },
  ])
    test(`${view} a ${width} px, zoom ${zoom}: conserva filtros, orden, vista, foco y posición`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height });
      const cards = view === "bloques" || width < 768 || zoom === 2;
      await open(
        page,
        `/machines?vista=${view}&orden=next&direccion=${view === "lista" ? "asc" : "desc"}`,
      );
      if (zoom === 2) await page.addStyleTag({ content: "html { zoom: 2; }" });
      if (width < 768) await page.getByRole("button", { name: /Filtros/ }).click();
      await page.getByRole("searchbox", { name: "Buscar máquinas" }).fill("ICE24");
      await expect(page).toHaveURL(/q=ICE24/);
      if (view === "lista") {
        if (cards) await page.getByRole("button", { name: /^Orden ascendente/ }).click();
        else await page.getByRole("button", { name: /Próximo mantenimiento/ }).click();
      }
      await expect(page).toHaveURL(/orden=next&direccion=desc/);
      const list = await page.evaluate(listState);
      const links = page.locator("main a[data-row-link]");
      const target = links.last();
      const id = await target.getAttribute("id");
      await target.scrollIntoViewIfNeeded();
      const scrolled = await page.evaluate(() => window.scrollY);
      expect(scrolled, "the target row needs a reading position to restore").toBeGreaterThan(0);
      // Reading position = where the row sits on screen; folded filters may change scrollY.
      const rowTop = () =>
        page.evaluate(
          (linkId) => document.getElementById(linkId!)!.getBoundingClientRect().top,
          id,
        );
      const before = await rowTop();
      // Text selection inside a row does not navigate.
      await page.evaluate((linkId) => {
        const row = document.getElementById(linkId!)!.closest("tr, article")!;
        const cell = row.querySelector("td, p")!;
        const range = document.createRange();
        range.selectNodeContents(cell);
        getSelection()!.removeAllRanges();
        getSelection()!.addRange(range);
      }, id);
      await page.evaluate((linkId) => {
        const row = document.getElementById(linkId!)!.closest("tr");
        row?.querySelector("td")?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      }, id);
      expect(await page.evaluate(listState)).toBe(list);
      await page.evaluate(() => getSelection()!.removeAllRanges());
      // Open the record: a plain click on a non-link cell in the table, the action in cards.
      const tableRow = page.locator(`tr:has(#${id})`);
      if (view === "lista" && width >= 768 && zoom === 1)
        await tableRow.getByRole("cell").nth(2).click();
      else await target.click();
      await expect(page.locator("main:visible h1")).toBeFocused();
      await expect(page.locator("main:visible h1")).toHaveCSS("outline-style", "none");
      await expect(page).toHaveURL(/\/machines\/[0-9a-f-]+\?desde=/);
      expect(new URL(page.url()).searchParams.get("desde")).toBe(list);
      await expect(page.locator("main:visible")).toHaveAttribute("data-page-ready", "true");
      // A full-document load drops the zoom style; keep the same 200% on the record and back.
      if (zoom === 2) await page.addStyleTag({ content: "html { zoom: 2; }" });
      // Act: open the existing edit form, change a field and cancel.
      await page.getByRole("button", { name: "Editar máquina" }).click();
      const form = page.getByRole("form", { name: "Editar máquina" });
      await form.getByLabel("Nombre").fill("Cambio que no se guarda");
      await form.getByRole("button", { name: "Cancelar" }).click();
      await expect(form).toHaveCount(0);
      await expect(page.getByRole("heading", { level: 1 })).not.toHaveText(
        "Cambio que no se guarda",
      );
      // Only one «Volver a Máquinas» is visible (compact navigation on mobile).
      await expect(page.getByRole("link", { name: /^Volver a Máquinas$/ })).toHaveCount(1);
      await page.getByRole("link", { name: "Volver a Máquinas", exact: true }).click();
      await expect(page.locator(`#${id}`)).toBeFocused();
      await expect.poll(() => page.evaluate(listState)).toBe(list);
      // Folded behind «Filtros» on mobile: read the field itself, not its accessible role.
      await expect(page.locator("main input[type=search]")).toHaveValue("ICE24");
      await expect(
        page.getByRole("radio", { name: view === "lista" ? "Tabla" : "Tarjetas", exact: true }),
      ).toBeChecked();
      if (cards) {
        await expect(page.getByRole("combobox", { name: "Ordenar por" })).toHaveValue("next");
        await expect(page.getByRole("button", { name: /^Orden descendente/ })).toBeVisible();
      } else
        await expect(
          page.getByRole("columnheader", { name: /Próximo mantenimiento/ }),
        ).toHaveAttribute("aria-sort", "descending");
      await expect.poll(async () => Math.abs((await rowTop()) - before)).toBeLessThan(48);
      expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
      await expect(page.locator(`#${id}`)).toBeInViewport();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
      ).toBe(true);
      // Browser Back walks history without loops or piled-up parameters. The cancelled edit left
      // the unsaved-changes guard's same-URL entry (shared F6-11 behavior, reported in QA UXD-20),
      // so the record takes one extra Back before the list.
      await page.goBack();
      await expect(page).toHaveURL(/\/machines\/[0-9a-f-]+\?desde=/);
      expect(page.url().match(/desde=/g)).toHaveLength(1);
      await page.goBack();
      await expect(page).toHaveURL(/\/machines\/[0-9a-f-]+\?desde=/);
      await page.goBack();
      await expect.poll(() => page.evaluate(listState)).toBe(list);
      expect(page.url()).not.toMatch(/volverA|desde/);
    });

  test("sin origen u origen inválido vuelve a /machines; una fila ausente enfoca el título", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    const machine = machines[0]!;
    for (const from of ["", "?desde=https%3A%2F%2Fevil.test%2Fmachines", "?desde=%2Fbranches"]) {
      await open(page, `/machines/${machine.id}${from}`);
      await expect(
        page.getByRole("link", { name: "Volver a Máquinas", exact: true }),
      ).toHaveAttribute("href", `/machines?volverA=fila-${machine.id}`);
    }
    // The record no longer matches the list filters: focus goes to a reasonable fallback.
    await open(
      page,
      `/machines/${machine.id}?desde=${encodeURIComponent("/machines?q=sin-coincidencias")}`,
    );
    await page.getByRole("link", { name: "Volver a Máquinas", exact: true }).click();
    await expect(page).toHaveURL(/\/machines\?q=sin-coincidencias$/);
    await expect(page.getByRole("heading", { level: 1, name: "Máquinas" })).toBeFocused();
  });

  test("teclado: el enlace de la fila es la única parada y Enter abre la ficha", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page, "/machines");
    const first = page.locator("main a[data-row-link]").first();
    await first.focus();
    await expect(first).toHaveAccessibleName(/^Ver máquina /);
    const row = page.locator("main tbody tr").first();
    expect(await row.locator("a, button, input, [tabindex]").count()).toBe(1);
    await expect(row).toHaveCSS("cursor", "pointer");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/machines\/[0-9a-f-]+\?desde=%2Fmachines/);
  });
});

/** UXD-20 captures at the widths the general gallery does not cover (it has 375/768/1280/1440). */
for (const width of [360, 1920])
  test.describe(`UXD-20 · capturas a ${width} px`, () => {
    test.use({ viewport: { width, height: 1000 } });
    for (const view of ["lista", "bloques"])
      test(`Máquinas en ${view}`, async ({ page }) => {
        await open(page, `/machines?vista=${view}`);
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        ).toBe(true);
        expect(await seriousViolations(page)).toEqual([]);
        await expect(page).toHaveScreenshot(`uxd20-maquinas-${view}--${width}.png`, {
          fullPage: true,
          stylePath: join(import.meta.dirname, "../../visual/screenshot.css"),
        });
      });
    test("ficha con origen", async ({ page }) => {
      const list = "/machines?q=ICE24&orden=next&direccion=desc";
      await open(page, `/machines/${machines[0]!.id}?desde=${encodeURIComponent(list)}`);
      await page.locator("main h1").focus();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      ).toBe(true);
      await expect(page.getByRole("link", { name: /^Volver a Máquinas$/ })).toHaveCount(1);
      await expect(page).toHaveScreenshot(`uxd20-ficha--${width}.png`, {
        fullPage: true,
        stylePath: join(import.meta.dirname, "../../visual/screenshot.css"),
      });
    });
  });
