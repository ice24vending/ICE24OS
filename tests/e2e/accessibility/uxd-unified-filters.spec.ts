import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { DEMO_ACCOUNTS } from "../../../apps/private-web/src/server/demo/fixtures";
import { UI_QUALITY, UI_QUALITY_BASES, useReviewState } from "../../visual/review-page";
import { REVIEW_ROUTES, type ReviewState } from "../../visual/ux-review.routes";
import { seriousViolations } from "./axe";

const machine = DEMO_ACCOUNTS.polar.machines[0]!;
const branch = DEMO_ACCOUNTS.polar.branches[0]!;
const active = (page: Page) => page.getByRole("group", { name: "Filtros activos", exact: true });
const toggle = (page: Page) => page.getByRole("button", { name: /^Filtros(?: \(\d+\))?$/ });
const pathAndQuery = (page: Page) => {
  const url = new URL(page.url());
  return url.pathname + url.search;
};

async function open(page: Page, routeId: string, path: string, state?: ReviewState) {
  const route = REVIEW_ROUTES.find((item) => item.id === routeId)!;
  await page.clock.setFixedTime(new Date(UI_QUALITY.demoNow));
  await useReviewState(page.context(), route, state ?? route.states[0]!, UI_QUALITY_BASES.web);
  await page.goto(path);
  await expect(page.locator("main#main-content")).toHaveAttribute(
    routeId === "ui-wo-01" ? "data-work-orders-ready" : "data-page-ready",
    "true",
  );
}

async function expand(page: Page, width: number) {
  if (width < 768) {
    await expect(toggle(page)).toHaveAttribute("aria-expanded", "false");
    await toggle(page).click();
  }
  await expect(page.getByRole("group", { name: "Filtros", exact: true })).toBeVisible();
}

async function fold(page: Page, width: number, count: number) {
  if (width < 768) {
    if ((await toggle(page).getAttribute("aria-expanded")) === "true") await toggle(page).click();
    await expect(toggle(page)).toHaveAccessibleName(`Filtros (${count})`);
    await expect(page.getByRole("group", { name: "Filtros", exact: true })).toBeHidden();
  }
  await expect(active(page).getByRole("button", { name: /^Quitar / })).toHaveCount(count);
  for (const chip of await active(page).getByRole("button").all()) {
    await expect(chip).toBeVisible();
    const box = await chip.boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(44);
  }
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
    .toBe(true);
}

async function capture(page: Page, testInfo: TestInfo, name: string) {
  expect(await seriousViolations(page)).toEqual([]);
  await page.evaluate(() => {
    (document.activeElement as HTMLElement | null)?.blur();
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  });
  const path = testInfo.outputPath(name);
  await page.screenshot({
    path,
    fullPage: true,
    animations: "disabled",
    style: readFileSync(join(import.meta.dirname, "../../visual/screenshot.css"), "utf8"),
  });
  await testInfo.attach(name, { path, contentType: "image/png" });
}

for (const width of [360, 768, 1280, 1920]) {
  test.describe(`UXD-21 · filtros unificados a ${width} px`, () => {
    test.use({ viewport: { width, height: 1000 } });

    test("Máquinas: debounce con foco, ficha y limpieza conservan vista y orden", async ({
      page,
    }, testInfo) => {
      const view = width === 360 || width === 1280 ? "bloques" : "lista";
      await open(
        page,
        "maquinas",
        `/machines?vista=${view}&orden=next&direccion=desc&sucursalFiltro=${branch.id}&estado=available`,
      );
      await fold(page, width, 2);
      await expand(page, width);
      const search = page.getByRole("searchbox", { name: "Buscar máquinas", exact: true });
      await search.fill("ICE24");
      await expect(search).toBeFocused();
      await expect(page).toHaveURL((url) => url.searchParams.get("q") === "ICE24");
      await expect(search).toBeFocused();
      await expect(search).toHaveValue("ICE24");
      await fold(page, width, 3);
      await capture(page, testInfo, `uxd21-maquinas-filtros--${width}.png`);

      const original = pathAndQuery(page);
      const link = page.locator("main a[data-row-link]").first();
      const id = await link.getAttribute("id");
      expect(id).toBeTruthy();
      await link.focus();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL((url) => url.searchParams.get("desde") === original);
      await page.getByRole("link", { name: "Volver a Máquinas", exact: true }).click();
      await expect.poll(() => pathAndQuery(page)).toBe(original);
      await expect(page.locator(`[id="${id}"]`)).toBeFocused();
      await expect(
        page.getByRole("radio", { name: view === "lista" ? "Tabla" : "Tarjetas", exact: true }),
      ).toBeChecked();
      await fold(page, width, 3);

      await active(page)
        .getByRole("button", { name: "Quitar Búsqueda: ICE24", exact: true })
        .click();
      await expect(page).toHaveURL(
        (url) =>
          !url.searchParams.has("q") &&
          url.searchParams.get("sucursalFiltro") === branch.id &&
          url.searchParams.get("estado") === "available",
      );
      await expect(
        active(page).getByRole("button", { name: `Quitar Sucursal: ${branch.name}`, exact: true }),
      ).toBeFocused();
      await active(page).getByRole("button", { name: "Limpiar filtros", exact: true }).click();
      await expect(page).toHaveURL(
        (url) =>
          url.searchParams.get("vista") === view &&
          url.searchParams.get("orden") === "next" &&
          url.searchParams.get("direccion") === "desc" &&
          !["q", "sucursalFiltro", "estado", "cursor"].some((key) => url.searchParams.has(key)),
      );
      await expect(active(page)).toHaveCount(0);
      await expect(width < 768 ? toggle(page) : search).toBeFocused();
    });

    test("Tickets: quitar uno y volver del detalle mantienen los demás y la vista", async ({
      page,
    }) => {
      await open(
        page,
        "tickets-list",
        `/maintenance/tickets?vista=bloques&sort=recent&limit=10&machineId=${machine.id}`,
      );
      await expand(page, width);
      const priority = page.getByRole("combobox", { name: "Prioridad", exact: true });
      await priority.focus();
      await priority.selectOption("high");
      await expect(page).toHaveURL((url) => url.searchParams.get("priority") === "high");
      await expect(priority).toBeFocused();
      await fold(page, width, 2);
      const original = Object.fromEntries(new URL(page.url()).searchParams);
      const link = page.getByRole("link", { name: "Ver ticket TKT-000001", exact: true });
      const id = await link.getAttribute("id");
      expect(id).toBeTruthy();
      await link.focus();
      await page.keyboard.press("Enter");
      await expect(
        page.getByRole("heading", { level: 1, name: "Detalle del ticket", exact: true }),
      ).toBeVisible();
      await page.getByRole("link", { name: "Volver a tickets", exact: true }).click();
      await expect
        .poll(() => Object.fromEntries(new URL(page.url()).searchParams))
        .toEqual(original);
      await expect(page.locator(`[id="${id}"]`)).toBeFocused();
      await fold(page, width, 2);
      await active(page)
        .getByRole("button", { name: "Quitar Prioridad: Alta", exact: true })
        .click();
      await expect(page).toHaveURL(
        (url) =>
          !url.searchParams.has("priority") && url.searchParams.get("machineId") === machine.id,
      );
      await expect(
        active(page).getByRole("button", { name: `Quitar Máquina: ${machine.code}`, exact: true }),
      ).toBeFocused();
      await active(page).getByRole("button", { name: "Limpiar filtros", exact: true }).click();
      await expect(page).toHaveURL(
        (url) =>
          url.searchParams.get("vista") === "bloques" &&
          url.searchParams.get("sort") === "recent" &&
          url.searchParams.get("limit") === "10" &&
          !["machineId", "priority", "cursor"].some((key) => url.searchParams.has(key)),
      );
      await expect(active(page)).toHaveCount(0);
      await expect(
        width < 768
          ? toggle(page)
          : page.getByRole("searchbox", { name: "Buscar por folio", exact: true }),
      ).toBeFocused();
      await expect(page.getByRole("radio", { name: "Tarjetas", exact: true })).toBeChecked();
    });

    test("Auditoría: select inmediato y fichas plegadas conservan el ámbito global", async ({
      page,
    }, testInfo) => {
      await open(page, "auditoria", "/audit?scope=global&result=SUCCESS&from=2026-10-01", {
        id: "platform",
        label: "Administración ICE24",
        demo: { persona: "platform" },
      });
      await fold(page, width, 2);
      await expand(page, width);
      const operation = page.getByRole("combobox", { name: "Tipo de evento", exact: true });
      await operation.focus();
      await operation.selectOption("FREQUENCY_OVERRIDE_CREATED");
      await expect(page).toHaveURL(
        (url) => url.searchParams.get("operation") === "FREQUENCY_OVERRIDE_CREATED",
      );
      await expect(operation).toBeFocused();
      await fold(page, width, 3);
      await capture(page, testInfo, `uxd21-auditoria-filtros--${width}.png`);
      await active(page)
        .getByRole("button", {
          name: "Quitar Tipo de evento: Frecuencia de mantenimiento ajustada",
          exact: true,
        })
        .click();
      await expect(page).toHaveURL(
        (url) =>
          !url.searchParams.has("operation") &&
          url.searchParams.get("result") === "SUCCESS" &&
          url.searchParams.get("from") === "2026-10-01" &&
          url.searchParams.get("scope") === "global",
      );
      await expect(active(page).locator("button:focus")).toHaveCount(1);
      await active(page).getByRole("button", { name: "Limpiar filtros", exact: true }).click();
      await expect(page).toHaveURL(
        (url) => url.pathname === "/audit" && url.searchParams.toString() === "scope=global",
      );
      await expect(active(page)).toHaveCount(0);
      await expect(
        width < 768 ? toggle(page) : page.locator('main input[name="from"]'),
      ).toBeFocused();
      await expect(page.locator('main select[name="scope"]')).toHaveValue("global");
    });

    test("Órdenes: limpiar conserva alcance, tablero y límite sin formulario Aplicar", async ({
      page,
    }) => {
      await open(
        page,
        "ui-wo-01",
        `/maintenance/work-orders?view=assigned&vista=bloques&limit=100&machineId=${machine.id}`,
        {
          id: "normal",
          label: "Operación",
          demo: { maintenance: "operation" },
        },
      );
      await expand(page, width);
      const state = page.getByRole("combobox", { name: "Estado", exact: true });
      await state.focus();
      await state.selectOption("overdue");
      await expect(page).toHaveURL((url) => url.searchParams.get("state") === "overdue");
      await expect(state).toBeFocused();
      await fold(page, width, 2);
      await expect(page.getByRole("button", { name: /^Aplicar/ })).toHaveCount(0);
      await active(page)
        .getByRole("button", { name: "Quitar Estado: Vencido", exact: true })
        .click();
      await expect(page).toHaveURL(
        (url) =>
          !url.searchParams.has("state") &&
          url.searchParams.get("machineId") === machine.id &&
          url.searchParams.get("view") === "assigned",
      );
      await expect(active(page).getByRole("button", { name: /^Quitar Máquina:/ })).toBeFocused();
      await active(page).getByRole("button", { name: "Limpiar filtros", exact: true }).click();
      await expect(page).toHaveURL(
        (url) =>
          url.searchParams.get("view") === "assigned" &&
          url.searchParams.get("vista") === "bloques" &&
          url.searchParams.get("limit") === "100" &&
          !["state", "machineId", "assigneeId", "cursor"].some((key) => url.searchParams.has(key)),
      );
      await expect(active(page)).toHaveCount(0);
      await expect(
        width < 768
          ? toggle(page)
          : page.getByRole("searchbox", { name: "Buscar por folio", exact: true }),
      ).toBeFocused();
      await expect(page.getByRole("radio", { name: "Tablero", exact: true })).toBeChecked();
    });
  });
}
