/**
 * UXD-15 · Common frame: section tabs keep their place between sibling screens, every page ends
 * with the same space, «Ir al contenido» clears the sticky topbar and the Sucursal editor keeps
 * keyboard focus. Positions are compared between screens, never against fixed pixel values.
 */
import { expect, test, type Page } from "@playwright/test";
import { UI_QUALITY, UI_QUALITY_BASES, useReviewState } from "../../visual/review-page";
import { REVIEW_ROUTES } from "../../visual/ux-review.routes";
import { DEMO_ACCOUNTS } from "../../../apps/private-web/src/server/demo/fixtures";

const route = REVIEW_ROUTES.find((r) => r.id === "sucursales")!;
const branch = DEMO_ACCOUNTS.polar.branches[0]!;
const WIDTHS = [390, 768, 1280, 1440, 1920] as const;

async function open(page: Page, path: string) {
  await page.clock.setFixedTime(new Date(UI_QUALITY.demoNow));
  await useReviewState(
    page.context(),
    route,
    { id: "normal", label: "Dueño" },
    UI_QUALITY_BASES.web,
  );
  await page.goto(path);
  await ready(page);
}

async function ready(page: Page) {
  await expect(page.locator("#main-content:visible")).not.toHaveAttribute(
    "data-page-ready",
    "false",
  );
  await expect(page.locator("#main-content h1")).toHaveCount(1);
}

/** Document positions of the section tabs and the title. */
const frame = (page: Page) =>
  page.evaluate(() => {
    const top = (selector: string) => {
      const element = document.querySelector(`#main-content ${selector}`);
      return element ? Math.round(element.getBoundingClientRect().top + window.scrollY) : null;
    };
    // Maintenance tabs follow a variable number of indicators. Compare their gap to the header.
    const header = document.querySelector("#main-content .ids-operational-header");
    const tabs = document.querySelector("#main-content .ids-page-header__navigation");
    return {
      tabs:
        tabs && !tabs.getClientRects().length
          ? null
          : header && tabs
            ? Math.round(tabs.getBoundingClientRect().top - header.getBoundingClientRect().bottom)
            : top(".ids-page-header__navigation"),
      title: top("h1"),
      left: Math.round(document.querySelector("#main-content h1")!.getBoundingClientRect().left),
    };
  });

test.describe("UXD-15 · Marco común", () => {
  for (const width of [390, 1280])
    test(`las pestañas de sección no se mueven entre pantallas hermanas a ${width}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      const groups: { name: string; path: string; tab?: string }[][] = [
        [
          { name: "Máquinas", path: "/machines" },
          { name: "Solicitudes", path: "/machines", tab: "Solicitudes" },
        ],
        [
          { name: "Calendario de mantenimiento", path: "/maintenance?view=calendar" },
          { name: "Actividades de mantenimiento", path: "/maintenance?view=list" },
          { name: "Tickets de mantenimiento", path: "/maintenance/tickets" },
          { name: "Órdenes de trabajo", path: "/maintenance/work-orders" },
        ],
        [
          { name: "Mi cuenta", path: "/account" },
          { name: "Usuarios", path: "/account", tab: "Usuarios" },
          { name: "Transferencias", path: "/account", tab: "Transferencias" },
          { name: "Componentes y frecuencias", path: "/account", tab: "Componentes y frecuencias" },
        ],
      ];
      for (const group of groups) {
        const positions = [];
        for (const screen of group) {
          await open(page, screen.path);
          if (screen.tab && width >= 1200) {
            const link = page
              .locator(".shell-sidebar")
              .getByRole("link", { name: screen.tab, exact: true });
            await link.click();
            await expect(link).toHaveAttribute("aria-current", "page");
            await ready(page);
          } else if (screen.tab) {
            const tab = page
              .getByRole("navigation", { name: "Secciones" })
              .getByRole("button", { name: screen.tab, exact: true });
            await tab.click();
            await expect(tab).toHaveAttribute("aria-pressed", "true");
            await ready(page);
          }
          // The title still names the active screen; the tabs stay in the same place.
          await expect(page.getByRole("heading", { level: 1 })).toHaveText(screen.name);
          await expect(page.locator("main:visible")).toHaveCount(1);
          await expect(page.locator("main .ids-page-header__navigation")).toBeVisible({
            visible: width === 390,
          });
          if (screen.path.startsWith("/maintenance")) {
            const navigation = page.locator("#main-content .ids-page-header__navigation");
            await expect(navigation).toBeVisible({ visible: width === 390 });
            if (width === 390) {
              await expect(navigation.locator("a:visible")).toHaveCount(4);
              expect((await frame(page)).tabs).toBeGreaterThan(0);
            } else {
              await expect(
                page.locator(
                  '.shell-sidebar :is(a[href="/maintenance"],a[href="/maintenance?view=list"],a[href="/maintenance/tickets"],a[href="/maintenance/work-orders"]):visible',
                ),
              ).toHaveCount(4);
            }
          }
          positions.push({ screen: screen.name, ...(await frame(page)) });
        }
        const [first, ...rest] = positions;
        for (const position of rest)
          expect(position, `${position.screen} frente a ${first!.screen}`).toMatchObject({
            tabs: first!.tabs,
            title: first!.title,
            left: first!.left,
          });
      }
    });

  test("Tickets termina con espacio y sus últimos controles quedan alcanzables", async ({
    page,
  }) => {
    for (const width of WIDTHS)
      for (const view of ["lista", "bloques"])
        for (const path of ["/maintenance/tickets", "/maintenance/tickets?metric=unassigned"]) {
          // Shorter than the shortest list: the space measured is the page's own, not leftover.
          await page.setViewportSize({ width, height: 700 });
          await open(page, `${path}${path.includes("?") ? "&" : "?"}vista=${view}`);
          await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
          const geometry = await page.evaluate(() => {
            const main = document.querySelector("#main-content")!;
            const controls = [...main.querySelectorAll<HTMLElement>("a, button, select, input")]
              .filter((element) => element.getClientRects().length > 0)
              .map((element) => element.getBoundingClientRect().bottom);
            const bottomBar = document.querySelector(".shell-bottom");
            const barTop =
              bottomBar && getComputedStyle(bottomBar).display !== "none"
                ? bottomBar.getBoundingClientRect().top
                : window.innerHeight;
            const last = main.lastElementChild!.getBoundingClientRect().bottom;
            return {
              endSpace: Math.round(
                document.querySelector(".shell-content")!.getBoundingClientRect().bottom - last,
              ),
              lastControlBottom: Math.max(...controls),
              barTop,
              overflow: document.documentElement.scrollWidth > window.innerWidth,
            };
          });
          const where = `${path} ${view} a ${width}`;
          expect(geometry.endSpace, where).toBeGreaterThanOrEqual(32);
          // The same space once, not added again by the screen.
          expect(geometry.endSpace, where).toBeLessThan(64);
          expect(geometry.lastControlBottom, where).toBeLessThanOrEqual(geometry.barTop);
          expect(geometry.overflow, where).toBe(false);
        }
  });

  for (const size of [
    { width: 390, zoom: 1 },
    { width: 768, zoom: 1 },
    { width: 1280, zoom: 2 },
  ])
    for (const path of ["/maintenance?view=list", "/maintenance/tickets", "/machines"])
      test(`Ir al contenido deja visible el destino en ${path} a ${size.width} y zoom ${size.zoom}`, async ({
        page,
      }) => {
        await page.setViewportSize({ width: size.width, height: 800 });
        await open(page, path);
        if (size.zoom === 2)
          await page.evaluate(() => {
            document.documentElement.style.zoom = "2";
          });
        await page.keyboard.press("Tab");
        await expect(page.getByRole("link", { name: "Ir al contenido" })).toBeFocused();
        await page.keyboard.press("Enter");
        await expect(page).toHaveURL(/#main-content$/);
        const covered = () =>
          page.evaluate(() => {
            const header = document.querySelector(".shell-topbar")!.getBoundingClientRect();
            const title = document.querySelector("#main-content h1")!.getBoundingClientRect();
            const main = document.querySelector("#main-content")!.getBoundingClientRect();
            return {
              mainBelowHeader: main.top >= header.bottom - 1,
              titleVisible: title.top >= header.bottom - 1 && title.bottom <= window.innerHeight,
            };
          });
        await expect.poll(covered).toEqual({ mainBelowHeader: true, titleVisible: true });
        // Tab continues inside the page and the focused control is not under the topbar.
        await page.keyboard.press("Tab");
        const focus = await page.evaluate(() => {
          const element = document.activeElement!;
          const header = document.querySelector(".shell-topbar")!.getBoundingClientRect();
          const box = element.getBoundingClientRect();
          return {
            inMain: Boolean(element.closest("#main-content")),
            visible: box.top >= header.bottom - 1 && box.bottom <= window.innerHeight,
            outline: getComputedStyle(element).outlineStyle,
          };
        });
        expect(focus.inMain).toBe(true);
        expect(focus.visible).toBe(true);
        expect(focus.outline).not.toBe("none");
      });

  for (const width of [390, 1280])
    test(`Sucursal: Editar, Cancelar, Guardar y error conservan el foco a ${width}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await open(page, `/branches/${branch.id}`);
      const edit = page.getByRole("button", { name: "Editar", exact: true });
      const name = page.getByLabel(/^Nombre/);
      const notBody = () => page.evaluate(() => document.activeElement !== document.body);

      // Opening focuses the first field; Cancelar without changes returns to «Editar».
      await edit.focus();
      await page.keyboard.press("Enter");
      await expect(name).toBeFocused();
      await page.getByRole("button", { name: "Cancelar", exact: true }).click();
      await expect(edit).toBeFocused();

      // Discarding changes through the dialog also returns to «Editar».
      await page.keyboard.press("Enter");
      await expect(name).toBeFocused();
      await name.fill("Sucursal con cambios");
      await page.getByRole("button", { name: "Cancelar", exact: true }).click();
      await page.getByRole("button", { name: "Descartar cambios", exact: true }).click();
      await expect(edit).toBeFocused();
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(branch.name);

      // A validation error keeps the editor open with focus on the field to fix.
      await page.keyboard.press("Enter");
      const latitude = await page.getByLabel(/^Latitud/).inputValue();
      await page.getByLabel(/^Latitud/).fill("500");
      await page.getByRole("button", { name: "Guardar cambios", exact: true }).click();
      await expect(page.getByLabel(/^Latitud/)).toBeFocused();
      // The browser's own range check stops the submit; the editor stays open.
      expect(
        await page
          .getByLabel(/^Latitud/)
          .evaluate((input: HTMLInputElement) => input.validity.valid),
      ).toBe(false);
      await expect(page.getByRole("form", { name: "Editar sucursal" })).toBeVisible();

      // Saving returns to «Editar» after the record reloads, never to the document body.
      await page.getByLabel(/^Latitud/).fill(latitude);
      await name.fill(`${branch.name} editada`);
      await page.getByRole("button", { name: "Guardar cambios", exact: true }).click();
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(`${branch.name} editada`);
      await expect(edit).toBeFocused();
      expect(await notBody()).toBe(true);
    });

  test("Sucursal: un conflicto al guardar deja el foco en el formulario", async ({ page }) => {
    await page.clock.setFixedTime(new Date(UI_QUALITY.demoNow));
    await useReviewState(
      page.context(),
      route,
      { id: "conflict", label: "Conflicto", demo: { scenario: "conflict" } },
      UI_QUALITY_BASES.web,
    );
    await page.goto(`/branches/${branch.id}`);
    await ready(page);
    await page.getByRole("button", { name: "Editar", exact: true }).click();
    await page.getByLabel("Notas", { exact: true }).fill("Cambio en conflicto");
    const save = page.getByRole("button", { name: "Guardar cambios", exact: true });
    await save.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByText("Tus cambios siguen en el formulario")).toBeVisible();
    await expect(save).toBeFocused();
  });
});
