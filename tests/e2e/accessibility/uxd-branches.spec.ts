import { expect, test, type Page } from "@playwright/test";
import { UI_QUALITY, UI_QUALITY_BASES, useReviewState } from "../../visual/review-page";
import { REVIEW_ROUTES, type ReviewState } from "../../visual/ux-review.routes";
import { seriousViolations } from "./axe";
import { DEMO_ACCOUNTS } from "../../../apps/private-web/src/server/demo/fixtures";
import { branchOverviewPageSchema } from "../../../packages/contracts/src/equipment";
const route = REVIEW_ROUTES.find((r) => r.id === "sucursales")!;
const branch = DEMO_ACCOUNTS.polar.branches[0]!;
async function open(
  page: Page,
  path = "/branches",
  state: ReviewState = { id: "normal", label: "Dueño" },
) {
  await page.clock.setFixedTime(new Date(UI_QUALITY.demoNow));
  await useReviewState(page.context(), route, state, UI_QUALITY_BASES.web);
  await page.goto(path);
  await expect(page.locator("#main-content:visible")).toHaveAttribute("data-page-ready", "true");
}
test.describe("UXD-30 · Directorio", () => {
  for (const width of [320, 360, 375, 768, 1280, 1440, 1920]) {
    test(`filtrar, ordenar, cambiar de vista y volver a ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await open(page);
      const mobile = page.getByRole("button", { name: /^Filtros/ });
      if (width < 768) await mobile.click();
      const search = page.getByRole("searchbox", { name: "Buscar sucursales" });
      const state = page.getByRole("combobox", { name: "Estado de la sucursal" });
      if (width >= 768) {
        expect((await search.boundingBox())!.y).toBeCloseTo((await state.boundingBox())!.y, 0);
      }
      const more = page.getByRole("button", { name: /^Más filtros/ });
      await more.press("Enter");
      await page.getByRole("combobox", { name: "Ciudad", exact: true }).selectOption("Monterrey");
      await expect(more).toHaveText("Más filtros (1)");
      await more.click();
      await search.fill("Cumbres");
      await search.press("Enter");
      await expect(page).toHaveURL(/q=Cumbres/);
      const summary = page.getByRole("region", { name: "Resumen de sucursales" });
      await expect(summary.locator("strong")).toHaveText(["1", "1", "0", "1"]);
      await summary.getByRole("link", { name: /^Con máquinas fuera de servicio/ }).click();
      await expect(state).toHaveValue("fuera-de-servicio");
      if (width < 768) {
        await expect(mobile).toHaveText("Filtros (3)");
        await mobile.click();
      }
      const row = page.locator(".branches-table tbody tr");
      await expect(row).toHaveCount(1);
      await expect(row.locator("a")).toHaveCount(1);
      if (width <= 768) {
        await expect(row.locator(".ids-table__go")).toHaveCSS("display", "flex");
        expect(
          await row
            .locator(".ids-table__go-label")
            .evaluate((el) => el.scrollWidth <= el.clientWidth),
        ).toBe(true);
      }
      await expect(row.locator(".ids-table__cell--numeric")).toHaveText(["4", "1"]);
      const order = page.getByRole("combobox", { name: "Ordenar por" });
      if (width <= 768) await order.selectOption("machines");
      else await page.getByRole("button", { name: "Equipos", exact: true }).click();
      await expect(page).toHaveURL(/orden=machines/);
      const table = page.getByRole("radio", { name: "Tabla", exact: true });
      await table.press("ArrowRight");
      const cards = page.getByRole("radio", { name: "Tarjetas", exact: true });
      await expect(cards).toBeFocused();
      await expect(page).toHaveURL(/vista=bloques/);
      await expect(order).toHaveValue("machines");
      const url = page.url();
      const card = page.getByRole("article", { name: "Cumbres" });
      await expect(card.locator("dd")).toHaveText(["4", "1"]);
      await expect(card.locator("a")).toHaveCount(1);
      // Arrow navigation may have left only a sliver of the filter bar above the sticky header.
      const clear = page.getByRole("button", { name: "Limpiar filtros" });
      await clear.evaluate((element) => element.scrollIntoView({ block: "center" }));
      expect((await clear.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      expect(await seriousViolations(page)).toEqual([]);
      const name = card.getByRole("heading", { name: "Cumbres" });
      await name.evaluate((element) => element.scrollIntoView({ block: "center" }));
      const box = (await name.boundingBox())!;
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await page.getByRole("link", { name: "Volver a Sucursales" }).click();
      await expect(page).toHaveURL(url);
      await expect(card.getByRole("link", { name: "Ver sucursal Cumbres" })).toBeFocused();
      await expect(cards).toBeChecked();
      await cards.press("ArrowLeft");
      await expect(page).toHaveURL(/vista=lista/);
      await expect(page.locator('th[aria-sort="ascending"]')).toHaveText("Equipos");
      await row.getByText("Cumbres", { exact: true }).first().click();
      await page.getByRole("link", { name: "Volver a Sucursales" }).click();
      await expect(row.getByRole("link")).toBeFocused();
      await page.getByRole("button", { name: "Quitar Ciudad: Monterrey" }).click();
      await expect(page).not.toHaveURL(/ciudad=/);
      await clear.click();
      await expect(summary.locator("strong")).toHaveText(["4", "3", "1", "1"]);
      await expect(width < 768 ? mobile : search).toBeFocused();
    });
  }
  test("cada indicador abre su conjunto y el selector respeta movimiento reducido", async ({
    page,
  }) => {
    await open(page);
    const summary = page.getByRole("region", { name: "Resumen de sucursales" });
    for (const [index, count] of [
      [1, 3],
      [2, 1],
      [3, 1],
      [0, 4],
    ] as const) {
      const metric = summary.getByRole("link").nth(index);
      await expect(metric.locator("strong")).toHaveText(String(count));
      await metric.click();
      await expect(page).toHaveURL(
        (url) =>
          url.searchParams.get("estado") ===
          [null, "active", "archived", "fuera-de-servicio"][index],
      );
      await expect(page.locator(".branches-table tbody tr")).toHaveCount(count);
    }
    const tags = page.locator(".branches-table .ids-tag");
    const sizes = await tags.evaluateAll((elements) =>
      elements.map((el) => [el.clientWidth, el.clientHeight].join("x")),
    );
    expect(new Set(sizes).size).toBe(1);
    await expect(page.locator(".ids-table__head")).toHaveCSS("position", "static");
    const bar = page.locator(".ids-segmented__indicator");
    await expect(bar).toBeVisible();
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(bar).toHaveCSS("transition-duration", "0s");
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await expect(bar).not.toHaveCSS("transition-duration", "0s");
    const before = (await bar.boundingBox())!;
    await page.getByRole("radio", { name: "Tabla", exact: true }).press("ArrowRight");
    const active = page.locator(".ids-segmented .ids-choice__row:has(input:checked)");
    await expect
      .poll(async () => Math.abs((await bar.boundingBox())!.x - (await active.boundingBox())!.x))
      .toBeLessThan(1);
    expect((await bar.boundingBox())!.x).toBeGreaterThan(before.x);
  });
  test("una tabla larga tiene desplazamiento propio y admite textos largos", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.route(
      (url) =>
        url.pathname === "/api/equipment" && url.searchParams.get("path") === "branches/overview",
      async (route) => {
        const response = await route.fetch();
        const [first] = branchOverviewPageSchema.parse(await response.json());
        const rows = Array.from({ length: 16 }, (_, i) => ({
          ...first!,
          id: `b0000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
          data: {
            ...first!.data,
            code: "A".repeat(40),
            name: "N".repeat(120) + i,
            city: "Ciudad de nombre muy largo ".repeat(4),
          },
        }));
        await route.fulfill({ response, json: rows });
      },
    );
    await open(page);
    const scroller = page.locator(".branches-table .ids-table__scroll");
    const head = scroller.locator("thead");
    await expect(head).toHaveCSS("position", "sticky");
    expect(await scroller.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    // Compare against the scrollport. The unscrolled collapsed table border occupies half a pixel.
    const top = (await scroller.boundingBox())!.y;
    await scroller.evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    await expect.poll(() => scroller.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    expect((await head.boundingBox())!.y).toBeCloseTo(top, 0);
    await page.setViewportSize({ width: 320, height: 800 });
    await expect(scroller.locator("table")).toHaveCSS("display", "block");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  });
});
test.describe("UXD-37A · Ubicación de sucursales", () => {
  test("guarda sin coordenadas, valida con teclado y permite añadir y borrar el punto", async ({
    page,
  }) => {
    await open(page, "/branches/new");
    await page.getByLabel(/^Nombre/).fill("Sucursal sin punto");
    await page.getByLabel(/^Dirección/).fill("Calle de prueba 1");
    const postal = page.getByLabel("Código postal");
    await page.keyboard.press("Tab");
    await expect(postal).toBeFocused();
    await postal.fill("00123");
    await postal.press("Enter");
    const location = page.getByRole("region", { name: "Ubicación", exact: true });
    const pending = location.getByText("Ubicación pendiente");
    await expect(pending).toBeVisible();
    await expect(location.getByText("00123")).toBeVisible();
    const edit = page.getByRole("button", { name: "Editar", exact: true });
    await edit.press("Enter");
    const latitude = page.getByLabel("Latitud");
    const longitude = page.getByLabel("Longitud");
    await expect(latitude).toHaveValue("");
    await expect(longitude).toHaveValue("");
    await latitude.fill("0");
    await latitude.press("Enter");
    await expect(longitude).toBeFocused();
    await expect(longitude).toHaveAccessibleDescription(
      /Escribe la latitud y la longitud o deja ambos campos vacíos/,
    );
    await longitude.fill("0");
    await longitude.press("Enter");
    await expect(location.getByText("0, 0", { exact: true })).toBeVisible();
    await page.reload();
    await expect(location.getByText("0, 0", { exact: true })).toBeVisible();
    await edit.press("Enter");
    await postal.clear();
    await latitude.clear();
    await longitude.clear();
    await longitude.press("Enter");
    await expect(pending).toBeVisible();
    await expect(location.getByText("00123")).toHaveCount(0);
  });

  for (const width of [320, 360, 390, 768, 1280, 1440, 1920]) {
    test(`busca por código postal y muestra la dirección larga a ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await open(page);
      if (width < 768) await page.getByRole("button", { name: /^Filtros/ }).click();
      const search = page.getByRole("searchbox", { name: "Buscar sucursales" });
      await search.fill("01231");
      await search.press("Enter");
      await expect(page.locator(".branches-table tbody tr")).toHaveCount(1);
      await page.getByRole("link", { name: "Ver sucursal Cumbres", exact: true }).press("Enter");
      const location = page.getByRole("region", { name: "Ubicación", exact: true });
      await expect(location.getByText("Ubicación pendiente")).toBeVisible();
      await expect(location.getByText("01231")).toBeVisible();
      await expect(page.locator(".branches-columns h2")).toHaveText([
        "Máquinas de la sucursal",
        "Próximos mantenimientos",
        "Responsable y contacto",
        "Ubicación",
        "Datos administrativos",
      ]);
      await page.getByRole("button", { name: "Editar", exact: true }).press("Enter");
      await expect(page.getByLabel(/^Nombre/)).toBeFocused();
      const address = "Calle de prueba " + "A".repeat(900);
      await page.getByLabel(/^Dirección/).fill(address);
      if (width === 1280)
        await page.evaluate(() => {
          document.documentElement.style.zoom = "2";
        });
      const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
      await expect.poll(fits).toBe(true);
      await page.getByRole("button", { name: "Guardar cambios" }).press("Enter");
      await expect(location.getByText(address)).toBeVisible();
      await expect.poll(fits).toBe(true);
      const machineTable = page
        .getByRole("region", { name: "Máquinas de la sucursal" })
        .locator(".ids-table__scroll");
      expect(await machineTable.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
      expect(await seriousViolations(page)).toEqual([]);
    });
  }
});

test.describe("UXD-02 · Sucursales", () => {
  for (const size of [
    { width: 375, zoom: 1 },
    { width: 1280, zoom: 2 },
    { width: 1440, zoom: 1 },
  ])
    for (const screen of [
      { path: "/branches", title: "Sucursales" },
      { path: "/branches/new", title: "Nueva sucursal" },
      { path: `/branches/${branch.id}`, title: "Detalle de sucursal" },
    ])
      test(`${screen.title} accesible a ${size.width} y zoom ${size.zoom}`, async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: 900 });
        await open(page, screen.path);
        if (size.zoom === 2)
          await page.evaluate(() => {
            document.documentElement.style.zoom = "2";
          });
        await expect(page).toHaveTitle(`${screen.title} · ICE24 OS`);
        await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
        await expect(page.locator("main:visible")).toHaveCount(1);
        await expect
          .poll(() =>
            page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
          )
          .toBe(true);
        expect(await seriousViolations(page)).toEqual([]);
        if (size.width === 375) {
          const small = await page
            .locator(
              "main button:visible, main input:not([type=checkbox]):visible, main select:visible, main a:visible",
            )
            .evaluateAll((elements) =>
              elements
                .filter((el) => el.getBoundingClientRect().height < 44)
                .map((el) => el.textContent || el.getAttribute("aria-label")),
            );
          expect(small).toEqual([]);
        }
      });
  test("preserves view and filters and returns focus to the row once", async ({ page }) => {
    await open(page, "/branches?q=Centro&vista=lista");
    await page.getByRole("radio", { name: "Tarjetas" }).check();
    await expect(page).toHaveURL(/vista=bloques/);
    await expect(page.getByRole("status", { name: "Cambio de vista" })).toHaveText(
      "Vista de tarjetas.",
    );
    await expect(page.getByText("Vista de tarjetas.", { exact: true })).toHaveCount(1);
    await page.getByRole("link", { name: `Ver sucursal ${branch.name}`, exact: true }).click();
    await page.getByRole("link", { name: "Volver a Sucursales" }).click();
    await expect(page).toHaveURL(/q=Centro.*vista=bloques/);
    await expect(
      page.getByRole("link", { name: `Ver sucursal ${branch.name}`, exact: true }),
    ).toBeFocused();
    await expect(page).not.toHaveURL(/volverA=/);
    await expect(page.getByRole("status", { name: "Cambio de vista" })).toBeEmpty();
  });
  for (const persona of ["admin", "technician", "readonly"] as const)
    test(`restricts actions and reach for ${persona}`, async ({ page }) => {
      const state = { id: persona, label: persona, demo: { persona } };
      await open(page, "/branches", state);
      await expect(page.getByRole("link", { name: "Nueva sucursal" })).toHaveCount(0);
      if (persona === "admin") {
        await expect(
          page.getByRole("link", { name: `Ver sucursal ${branch.name}`, exact: true }),
        ).toHaveCount(1);
        await expect(
          page.getByRole("link", { name: "Ver sucursal Cumbres", exact: true }),
        ).toHaveCount(0);
        await expect(
          page.locator("main:visible").getByText("Jorge Salinas", { exact: true }),
        ).toHaveCount(0);
        await expect(page.getByText("Asignado", { exact: true })).toBeVisible();
      }
      await page.goto(`/branches/${branch.id}`);
      await expect(page.locator("#main-content:visible")).toHaveAttribute(
        "data-page-ready",
        "true",
      );
      await expect(page.getByRole("button", { name: "Editar", exact: true })).toHaveCount(0);
      await page.goto("/branches/new");
      await expect(page.getByRole("button", { name: "Crear sucursal" })).toHaveCount(0);
    });
  test("creates, edits and protects unsaved data through the API", async ({ page }) => {
    await open(page, "/branches/new");
    await page.getByLabel(/^Nombre/).fill("Sucursal prueba");
    await page.getByLabel("Código", { exact: true }).fill("PRUEBA-01");
    await page.getByLabel(/^Dirección/).fill("Av. Universidad 180");
    await page.getByLabel("Ciudad", { exact: true }).fill("Monterrey");
    await page.getByLabel("Entidad federativa", { exact: true }).fill("Nuevo León");
    await page.getByLabel(/^Latitud/).fill("25.68");
    await page.getByLabel(/^Longitud/).fill("-100.31");
    await page.getByLabel("Notas", { exact: true }).fill("Acceso por el estacionamiento");
    await page.getByRole("link", { name: "Cancelar", exact: true }).click();
    await expect(page.getByRole("alertdialog")).toBeVisible();
    await page.getByRole("button", { name: "Seguir editando", exact: true }).click();
    await page.getByRole("button", { name: "Crear sucursal", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sucursal prueba");
    await page.getByRole("button", { name: "Editar", exact: true }).click();
    await page.getByLabel(/^Nombre/).fill("Sucursal prueba editada");
    await page.getByRole("button", { name: "Guardar cambios", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sucursal prueba editada");
    await expect(page.locator("dd").filter({ hasText: "PRUEBA-01" })).toBeVisible();
    await expect(page.getByText("Acceso por el estacionamiento", { exact: true })).toBeVisible();
  });
  test("keeps written notes on a version conflict", async ({ page }) => {
    await open(page, `/branches/${branch.id}`, {
      id: "conflict",
      label: "Conflicto",
      demo: { scenario: "conflict" },
    });
    await page.getByRole("button", { name: "Editar", exact: true }).click();
    await page.getByLabel("Notas", { exact: true }).fill("No perder estas notas");
    await page.getByRole("button", { name: "Guardar cambios", exact: true }).click();
    await expect(page.getByText("Tus cambios siguen en el formulario")).toBeVisible();
    await expect(page.getByLabel("Notas", { exact: true })).toHaveValue("No perder estas notas");
  });
});
