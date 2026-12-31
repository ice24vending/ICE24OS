import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import {
  UI_QUALITY,
  UI_QUALITY_BASES,
  openReviewState,
  useReviewState,
} from "../../visual/review-page";
import {
  PAGE_FRAME_VIEWPORTS,
  REVIEW_ROUTES,
  type ReviewRoute,
  type ReviewState,
} from "../../visual/ux-review.routes";
import { seriousViolations } from "./axe";

const screenIds = [
  "resumen",
  "sucursales",
  "maquinas",
  "avisos",
  "archivos",
  "suscripcion",
  "auditoria",
  "configuracion-cuenta",
  "perfil",
  "trabajos",
  "administracion-ice24",
  "sucursales-detalle",
  "machine-record",
] as const;

const executionRoute = REVIEW_ROUTES.find((route) => route.id === "ui-wo-02")!;
const exceptionCases: readonly { route: ReviewRoute; state: ReviewState }[] = [
  ...["enlace-otra-cuenta", "enlace-sin-permiso"].map((id) => {
    const route = REVIEW_ROUTES.find((item) => item.id === id)!;
    return { route, state: route.states[0]! };
  }),
  {
    route: {
      ...executionRoute,
      id: "execution-unavailable",
      path: "/maintenance/work-orders/not-an-id/execute",
    },
    state: { id: "unavailable", label: "Orden no disponible" },
  },
  {
    route: {
      ...executionRoute,
      id: "execution-error",
      path: "/maintenance/work-orders/10000000-0000-4000-8000-ffffffffffff/execute",
    },
    state: { id: "error", label: "Error de consulta de una orden inexistente" },
  },
];

async function open(page: Page, route: ReviewRoute, state?: ReviewState) {
  const selected = state ?? route.states[0]!;
  await page.clock.setFixedTime(new Date(UI_QUALITY.demoNow));
  await useReviewState(page.context(), route, selected, UI_QUALITY_BASES.web);
  const { problems } = await openReviewState(page, route, selected, UI_QUALITY_BASES);
  expect(problems).toEqual([]);
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
}

async function checkFrame(page: Page, width: number) {
  const geometry = await page.evaluate(() => {
    const box = (selector: string) => {
      // The section label gives way to breadcrumbs (rule 5.2): measure the one shown.
      const element = [...document.querySelectorAll<HTMLElement>(selector)].find((candidate) =>
        candidate.checkVisibility(),
      )!;
      const rect = element.getBoundingClientRect();
      return { left: rect.left, right: rect.right, width: rect.width };
    };
    return {
      // Without either on narrow details, the title itself carries the frame edge.
      section: box(
        ".shell-section, .shell-content .ids-breadcrumbs, .summary-hero, #main-content h1",
      ),
      title: box(".summary-hero, #main-content h1"),
      host: box(".shell-content"),
      overflow: document.documentElement.scrollWidth - window.innerWidth,
    };
  });
  expect(
    Math.abs(geometry.title.left - geometry.section.left),
    "group/title left edge",
  ).toBeLessThanOrEqual(1);
  expect(geometry.section.width, "shared 100rem frame").toBeLessThanOrEqual(1600);
  expect(geometry.overflow, "no horizontal page overflow").toBeLessThanOrEqual(1);
  expect(geometry.section.left - geometry.host.left, "small-screen gutter").toBeGreaterThanOrEqual(
    16,
  );
  if (width === 1920) {
    expect(geometry.section.width).toBe(1600);
    expect(
      Math.abs(
        geometry.section.left - geometry.host.left - (geometry.host.right - geometry.section.right),
      ),
      "frame centered within content area",
    ).toBeLessThanOrEqual(1);
  }
}

const screenshotOptions = {
  fullPage: true,
  stylePath: join(import.meta.dirname, "../../visual/screenshot.css"),
};

for (const width of PAGE_FRAME_VIEWPORTS) {
  test.describe(`UXD-14 · ${width}`, () => {
    test.use({ viewport: { width, height: 1000 } });
    for (const id of screenIds) {
      test(`${id}: shared frame and accessible content`, async ({ page }) => {
        const route = REVIEW_ROUTES.find((item) => item.id === id)!;
        expect(route, `review route ${id}`).toBeDefined();
        await open(page, route);
        await checkFrame(page, width);
        expect(await seriousViolations(page)).toEqual([]);
        await expect(page).toHaveScreenshot(`uxd14-${id}--${width}.png`, screenshotOptions);
      });
    }
    test("maintenance: shared frame without behavior changes", async ({ page }) => {
      const route: ReviewRoute = {
        id: "maintenance-frame",
        title: "Mantenimiento",
        path: "/maintenance",
        review: "Marco común",
        states: [{ id: "normal", label: "Normal", demo: { maintenance: "operation" } }],
      };
      await open(page, route);
      await checkFrame(page, width);
      expect(await seriousViolations(page)).toEqual([]);
      await expect(page).toHaveScreenshot(`uxd14-maintenance--${width}.png`, screenshotOptions);
    });
    for (const id of ["auditoria", "trabajos"] as const) {
      test(`${id}: denied state shares the frame`, async ({ page }) => {
        const route = REVIEW_ROUTES.find((item) => item.id === id)!;
        await open(page, route, {
          id: "denied",
          label: "Sin permiso",
          demo: { persona: "technician" },
        });
        await expect(page.getByText(/No tienes permiso para abrir/)).toBeVisible();
        await checkFrame(page, width);
        expect(await seriousViolations(page)).toEqual([]);
        await expect(page).toHaveScreenshot(`uxd14-${id}-denied--${width}.png`, {
          ...screenshotOptions,
          // The shell issues a fresh support UUID on every denied visit, as in screens.visual.ts.
          mask: [page.locator(".destination-denied__reference code")],
        });
      });
    }
    for (const { route, state } of exceptionCases) {
      test(`${route.id}: approved exception uses the reading frame`, async ({ page }) => {
        await open(page, route, state);
        if (route.id.startsWith("execution-"))
          await expect(page.getByRole("heading", { level: 1 })).toHaveText(
            route.id === "execution-error" ? "Consulta de la ejecución" : "Orden no disponible",
          );
        await checkFrame(page, width);
        const main = page.locator("#main-content:visible");
        await expect(main).toHaveClass(/ids-page-width--reading/);
        const contentWidth = await main.evaluate((element) =>
          Math.max(...[...element.children].map((child) => child.getBoundingClientRect().width)),
        );
        expect(contentWidth, "reading content stays within 60rem").toBeLessThanOrEqual(960);
        expect(await seriousViolations(page)).toEqual([]);
        await expect(page).toHaveScreenshot(`uxd14-${route.id}--${width}.png`, screenshotOptions);
      });
    }
    for (const maintenance of ["operation-empty", "operation-single", "operation-small"] as const) {
      test(`summary ${maintenance}: compact data and tracks`, async ({ page }) => {
        const route = REVIEW_ROUTES.find((item) => item.id === "resumen")!;
        await open(page, route, { id: maintenance, label: maintenance, demo: { maintenance } });
        await checkFrame(page, width);
        await page.locator(".summary-detail>summary").press("Enter");
        const charts = page.getByRole("region", { name: "Tablero operativo" });
        await expect(charts.locator(".ids-operational-chart table")).toHaveCount(3);
        if (maintenance === "operation-empty") {
          await expect(
            charts.getByText("Sin tickets reportados hoy", { exact: true }),
          ).toBeVisible();
        } else {
          await expect(charts.getByText("Por estado", { exact: true })).toBeVisible();
          await expect(charts.getByText("Por prioridad", { exact: true })).toBeVisible();
        }
        // Enter scrolls the disclosure into view. Check the expanded page with the KPI
        // links fully exposed below the sticky bar, as in the full-page capture.
        await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
        const bar = (await page.locator(".shell-topbar").boundingBox())!;
        const indicator = (await page.locator(".ids-kpi-link").nth(1).boundingBox())!;
        expect(indicator.y).toBeGreaterThanOrEqual(bar.y + bar.height);
        expect(indicator.height).toBeGreaterThanOrEqual(24);
        expect(await seriousViolations(page)).toEqual([]);
        await expect(page).toHaveScreenshot(
          `uxd14-resumen-${maintenance}--${width}.png`,
          screenshotOptions,
        );
      });
    }
    test("menu: Documentos precedes Administración and the mobile shortcuts include Perfil", async ({
      page,
    }) => {
      const route = REVIEW_ROUTES.find((item) => item.id === "resumen")!;
      await open(page, route, {
        id: "platform",
        label: "Administrador ICE24",
        demo: { persona: "platform", maintenance: "operation" },
      });
      if (width < 1024) await page.getByRole("button", { name: "Abrir menú", exact: true }).click();
      const menu =
        width < 1024
          ? page.getByRole("dialog", { name: "Menú", exact: true })
          : page.locator("#shell-sidebar");
      const parents = menu.locator(".shell-menu__group");
      await expect(parents).toHaveText([
        "General",
        "Equipos",
        "Mantenimiento",
        "Control sanitario",
        "Documentos",
        "Administración",
        "Demo",
      ]);
      await expect(menu.getByRole("list", { name: "Administración" }).getByRole("link")).toHaveText(
        [
          "Configuración",
          "Usuarios",
          "Transferencias",
          "Componentes y frecuencias",
          "Suscripción",
          "Auditoría",
          "Centro de trabajos",
          "Administración ICE24",
        ],
      );
      if (width === 360) {
        await expect(
          page
            .getByRole("navigation", { name: "Navegación inferior" })
            .getByRole("link", { includeHidden: true }),
        ).toHaveText(["Resumen", "Máquinas", "Mantenimiento", "Perfil"]);
      }
      expect(await seriousViolations(page)).toEqual([]);
      await expect(page).toHaveScreenshot(`uxd14-menu--${width}.png`, screenshotOptions);
    });
  });
}

test("sparse demo scenarios are selected through the existing panel", async ({ page }) => {
  const route = REVIEW_ROUTES.find((item) => item.id === "resumen")!;
  await open(page, route);
  for (const [scenario, label, count] of [
    ["operation-single", "Operación con un registro", 1],
    ["operation-small", "Operación con pocos registros", 3],
    ["operation", "Operación con actividad", 7],
  ] as const) {
    const panel = page.getByRole("complementary", { name: "Panel de demostración" });
    await panel.locator("summary").click();
    const selector = panel.getByRole("combobox", {
      name: /^Mantenimiento y offline \(simulación\)/,
    });
    await expect(selector.getByRole("option", { name: label, exact: true })).toHaveAttribute(
      "value",
      scenario,
    );
    await selector.selectOption(scenario);
    // Applying the scenario posts a new document at the same URL. Wait for that
    // document before opening the disclosure, so Enter cannot hit the old one.
    await Promise.all([
      page.waitForEvent("framenavigated", (frame) => frame === page.mainFrame()),
      panel.getByRole("button", { name: "Aplicar", exact: true }).click(),
    ]);
    await page.locator("main:visible[data-page-ready=true]").waitFor();
    await page.locator(".summary-detail>summary").press("Enter");
    await expect(page.locator(".summary-detail")).toHaveJSProperty("open", true);
    const table = page.getByRole("table", { name: "Tickets de hoy por estado y prioridad: datos" });
    await expect(
      table.getByRole("cell", { name: String(count), exact: true }).first(),
    ).toBeAttached();
    await expect(
      page
        .locator(".ids-operational-chart__value")
        .filter({ hasText: `de ${count}` })
        .first(),
    ).toBeVisible();
  }
});
