import { expect, test, type Page } from "@playwright/test";
import {
  DEMO_COOKIE,
  defaultDemoState,
  encodeDemoState,
  type DemoState,
} from "../../../apps/private-web/src/server/demo/state";
import { DEMO_ACCOUNTS, DEMO_MODELS } from "../../../apps/private-web/src/server/demo/fixtures";
import { UI_QUALITY, UI_QUALITY_BASES } from "../../visual/review-page";
import { seriousViolations } from "./axe";

const machine = DEMO_ACCOUNTS.polar.machines[0]!;
const recordPath = `/machines?machineId=${machine.id}`;
async function persona(page: Page, values: Partial<DemoState> = {}) {
  await page.context().addCookies([
    {
      name: DEMO_COOKIE,
      value: encodeDemoState({ ...defaultDemoState(), ...values }),
      url: UI_QUALITY_BASES.web,
      httpOnly: true,
    },
  ]);
}
async function accessible(page: Page) {
  await page.evaluate(() => window.scrollTo({ top: 0, left: 0, behavior: "instant" }));
  await expect(page.locator("h1")).toHaveCount(1);
  expect(await seriousViolations(page)).toEqual([]);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
  ).toBe(true);
}

for (const width of [375, 1440])
  test.describe(`UXD-00B · datos y accesibilidad · ${width}`, () => {
    test.use({ viewport: { width, height: 900 } });
    test.beforeEach(async ({ page }) => {
      await page.clock.setFixedTime(new Date(UI_QUALITY.demoNow));
      await page.emulateMedia({ reducedMotion: "reduce" });
      await persona(page);
    });

    test("Dueño ve condición, componentes, frecuencias y calendario", async ({ page }) => {
      await page.goto(recordPath);
      await expect(page).toHaveTitle("Ficha de máquina · ICE24 OS");
      const record = page.getByRole("main");
      await expect(record.locator("h1")).toBeFocused();
      await expect(record.getByRole("region", { name: "Condición", exact: true })).toContainText(
        "Condición técnica: Óptimo",
      );
      for (const [tab, heading] of [
        ["Componentes", "Componentes de la máquina"],
        ["Frecuencias y alertas", "Frecuencias y alertas"],
        ["Calendario", "Calendario"],
      ]) {
        await record.getByRole("tab", { name: tab!, exact: true }).click();
        await expect(record.getByRole("heading", { name: heading!, exact: true })).toBeVisible();
        await expect(record.locator('[aria-busy="true"]')).toHaveCount(0);
        await expect(record).not.toContainText(/No disponible|Sin registros|undefined/);
        if (tab === "Componentes")
          await expect(
            record.getByRole("table", { name: "Componentes de la máquina" }).locator("tbody tr"),
          ).toHaveCount(3);
        if (tab === "Frecuencias y alertas") {
          await expect(record).toContainText("Sanitizar depósito de agua");
          await expect(record).toContainText("Revisar filtro de agua");
          await expect(record).toContainText("2 semanas");
        }
        if (tab === "Calendario")
          await expect(
            record.getByRole("region", { name: "Actividades del día", exact: true }),
          ).toBeVisible();
        await accessible(page);
      }
      const tab = record.getByRole("tab", { name: "Componentes", exact: true });
      await tab.focus();
      await page.keyboard.press("ArrowRight");
      await expect(
        record.getByRole("tab", { name: "Frecuencias y alertas", exact: true }),
      ).toBeFocused();
      expect(
        await page.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle),
      ).not.toBe("none");
      for (const button of await record.getByRole("tab").all())
        expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      if (width === 1440) {
        await page.evaluate(() => {
          document.documentElement.style.zoom = "2";
        });
        await accessible(page);
      }
    });

    test("Resumen lee máquinas reales y conserva los estados auditados en SR-05", async ({
      page,
    }) => {
      await page.goto("/summary");
      const quickView = page.locator(".summary-screen__machines");
      await expect(quickView).toContainText(machine.code);
      await expect(quickView).toContainText(machine.name);
      await expect(quickView).toContainText("Disponible");
      await accessible(page);

      await persona(page, { maintenance: "empty" });
      await page.reload();
      await expect(page.getByText("No hay tareas por atender", { exact: true })).toBeVisible();
      await expect(page.locator(".summary-task-list li")).toHaveCount(0);
      await expect(page.getByRole("table", { name: "Tareas por atender" })).toHaveCount(0);
      await expect(quickView).toContainText(machine.name);

      await persona(page, { maintenance: "disabled" });
      await page.reload();
      await expect(page.getByText("Mantenimiento deshabilitado", { exact: true })).toBeVisible();
      await expect(page.getByText("No hay tareas por atender", { exact: true })).toHaveCount(0);
      await expect(quickView).toContainText(machine.name);

      await persona(page, { network: "error" });
      await page.reload();
      await expect(page.getByText("Sin datos", { exact: true }).first()).toBeVisible();
      await expect(quickView).not.toContainText(machine.name);
      await expect(page.getByText("No hay tareas por atender", { exact: true })).toHaveCount(0);
      await accessible(page);
    });

    test("Configuración presenta cuenta, usuarios, transferencias y frecuencias por modelo", async ({
      page,
    }) => {
      await page.goto("/account");
      await expect(page).toHaveTitle("Configuración de cuenta · ICE24 OS");
      // UXD-08: the four tabs, each with data, and the account data visible without expanding.
      const tabs = page.getByRole("navigation", { name: "Secciones" }).getByRole("button");
      await expect(tabs).toHaveText([
        "Mi cuenta",
        "Usuarios",
        "Transferencias",
        "Componentes y frecuencias",
      ]);
      const data = page.getByRole("region", { name: "Datos de la cuenta" });
      for (const text of [
        "Activa",
        "HPN240115AB1",
        "contacto@polar.demo.invalid",
        "Mantenimiento · $399.00 MXN al mes por sucursal",
      ])
        await expect(data).toContainText(text);
      await expect(data).not.toContainText("Sin capturar");
      await expect(page.locator("main summary")).toHaveCount(0);
      await expect(data.getByRole("button", { name: "Editar" })).toBeVisible();
      const modules = page.getByRole("region", { name: "Módulos contratados" });
      await expect(modules.getByRole("listitem")).toHaveCount(3);
      await expect(modules).not.toContainText("Desactivado por ICE24");
      await expect(page.getByRole("checkbox")).toHaveCount(0);
      await accessible(page);
      await page.getByRole("button", { name: "Usuarios", exact: true }).click();
      // UXD-09: the tab is a table of people; each row opens their own page.
      const users = page.getByRole("table", { name: "Usuarios de la cuenta" });
      await expect(users).toContainText(/@demo\.invalid/);
      await expect(users).not.toContainText("undefined");
      await expect(users).toContainText("Operaciones ICE24");
      await expect(users).toContainText("Administración ICE24");
      await accessible(page);
      await page.getByRole("button", { name: "Transferencias", exact: true }).click();
      const transfers = page.getByRole("table", { name: "Transferencias enviadas" });
      await expect(transfers.getByRole("row").filter({ hasText: "TRF-" })).toHaveCount(2);
      for (const state of ["Pendiente", "Aprobada"]) await expect(transfers).toContainText(state);
      await expect(page.getByRole("button", { name: /^Cancelar transferencia/ })).toHaveCount(1);
      await accessible(page);
      await page.getByLabel("Historial (3)").click();
      await expect(transfers.getByRole("row").filter({ hasText: "TRF-" })).toHaveCount(3);
      for (const state of ["Ejecutada", "Rechazada", "Cancelada"])
        await expect(transfers).toContainText(state);
      await accessible(page);
      await page.getByRole("button", { name: "Componentes y frecuencias", exact: true }).click();
      await expect(
        page
          .getByRole("table", { name: "Catálogo de componentes y refacciones" })
          .getByText("Prefiltro de sedimentos de 20 pulgadas", { exact: true }),
      ).toBeVisible();
      await expect(
        page
          .getByRole("table", { name: "Catálogo de componentes y refacciones" })
          .getByRole("row")
          .filter({ hasText: "ICE24" }),
      ).toHaveCount(5);
      await expect(
        page.getByRole("heading", { name: /^Sanitizar depósito de agua/ }),
      ).toBeVisible();
      await expect(page.getByRole("main")).not.toContainText("LIMPIAR_DEPOSITO");
      await page
        .getByRole("combobox", { name: "Modelo", exact: true })
        .selectOption(DEMO_MODELS[0].id);
      await expect(page.getByRole("heading", { name: /Revisar filtro de agua/ })).toBeVisible();
      await expect(page.getByRole("main")).not.toContainText(/No disponible|undefined/);
      await accessible(page);
      if (width === 1440) {
        await page.evaluate(() => {
          document.documentElement.style.zoom = "2";
        });
        await accessible(page);
      }
    });

    for (const role of ["technician", "readonly", "admin"] as const)
      test(`configuración de máquina respeta permisos de ${role}`, async ({ page }) => {
        await persona(page, { persona: role });
        await page.goto(recordPath);
        await page.getByRole("tab", { name: "Componentes", exact: true }).click();
        await expect(
          page.getByRole("table", { name: "Componentes de la máquina" }).locator("tbody tr"),
        ).toHaveCount(3);
        await expect(page.locator("main tbody summary.ids-button")).toHaveCount(
          role === "admin" ? 6 : 0,
        );
        await expect(
          page.locator("summary").filter({ hasText: "Crear componente propio" }),
        ).toHaveCount(0);
        await page.getByRole("tab", { name: "Frecuencias y alertas", exact: true }).click();
        await expect(
          page.getByText("Revisar filtro de agua", { exact: true }).first(),
        ).toBeVisible();
        if (role !== "admin")
          await expect(page.locator("main tbody summary.ids-button")).toHaveCount(0);
        await accessible(page);
        if (role !== "readonly") {
          await page.goto("/account");
          await expect(page.locator(".equipment-shell")).toHaveCount(0);
          await expect(page.getByRole("button", { name: "Invitar usuario" })).toHaveCount(0);
        }
      });

    test("Solo lectura ve las 4 pestañas con datos, sin Editar ni Cancelar (UXD-08)", async ({
      page,
    }) => {
      await persona(page, { persona: "readonly" });
      await page.goto("/account");
      await expect(page.getByRole("region", { name: "Datos de la cuenta" })).toContainText(
        "HPN240115AB1",
      );
      await expect(page.getByRole("button", { name: "Editar" })).toHaveCount(0);
      await page.getByRole("button", { name: "Transferencias", exact: true }).click();
      await expect(
        page
          .getByRole("table", { name: "Transferencias enviadas" })
          .getByRole("row")
          .filter({ hasText: "TRF-" }),
      ).toHaveCount(2);
      await expect(page.getByRole("button", { name: /Cancelar/ })).toHaveCount(0);
      await page.getByLabel("Historial (3)").click();
      await expect(
        page
          .getByRole("table", { name: "Transferencias enviadas" })
          .getByRole("row")
          .filter({ hasText: "TRF-" }),
      ).toHaveCount(3);
      await expect(page.getByRole("button", { name: /Cancelar/ })).toHaveCount(0);
      await accessible(page);
    });

    test("Bajío muestra un módulo desactivado por ICE24 en Mi cuenta (UXD-08)", async ({
      page,
    }) => {
      await persona(page, { account: "bajio", branch: DEMO_ACCOUNTS.bajio.branches[0]!.id });
      await page.goto("/account");
      const files = page
        .getByRole("region", { name: "Módulos contratados" })
        .getByRole("listitem")
        .filter({ hasText: "Archivos" });
      await expect(files).toContainText("Desactivado por ICE24");
      await accessible(page);
    });

    test("modo lectura conserva datos sin controles de edición de componentes", async ({
      page,
    }) => {
      await persona(page, { mode: "READ_ONLY" });
      await page.goto(recordPath);
      await page.getByRole("tab", { name: "Componentes", exact: true }).click();
      await expect(
        page.getByRole("table", { name: "Componentes de la máquina" }).locator("tbody tr"),
      ).toHaveCount(3);
      await expect(page.locator("main tbody summary.ids-button")).toHaveCount(0);
      await expect(
        page.getByText(/La cuenta está en modo lectura: puedes consultar/),
      ).toBeVisible();
      await accessible(page);
    });

    test("calendario separa carga, error con folio, vacío y desconexión", async ({ page }) => {
      let answer: "loading" | "error" | "empty" | "offline" = "loading";
      let release!: () => void;
      const pending = new Promise<void>((resolve) => {
        release = resolve;
      });
      await page.route("**/api/equipment?*", async (route) => {
        if (
          new URL(route.request().url()).searchParams.get("path") !==
          `maintenance/activities?machineId=${machine.id}&limit=100`
        )
          return route.continue();
        if (answer === "loading") await pending;
        if (answer === "offline") return route.abort("internetdisconnected");
        if (answer === "empty") return route.fulfill({ json: { items: [], nextCursor: null } });
        return route.fulfill({
          status: 503,
          json: {
            message: "No fue posible cargar el calendario.",
            code: "DEPENDENCY_UNAVAILABLE",
            correlationId: "c0ffee00-0000-4000-8000-0000000003e7",
          },
        });
      });
      await page.goto(recordPath);
      await page.getByRole("tab", { name: "Calendario", exact: true }).click();
      await expect(page.getByText("Cargando la información…")).toBeVisible();
      await expect(page.getByText(/Sin actividades programadas para esta máquina/)).toHaveCount(0);
      answer = "error";
      release();
      await expect(page.getByText("No fue posible cargar el calendario.")).toBeVisible();
      await expect(page.getByText("c0ffee00-0000-4000-8000-0000000003e7")).toBeVisible();
      await expect(page.getByText(/Sin actividades programadas para esta máquina/)).toHaveCount(0);
      await accessible(page);
      answer = "empty";
      await page.getByRole("button", { name: "Reintentar", exact: true }).click();
      await expect(page.getByText(/Sin actividades programadas para esta máquina/)).toBeVisible();
      await expect(page.getByText("No fue posible cargar el calendario.")).toHaveCount(0);
      answer = "offline";
      await page.getByRole("tab", { name: "Resumen", exact: true }).click();
      await page.getByRole("tab", { name: "Calendario", exact: true }).click();
      await expect(page.getByText(/Sin conexión\. Necesitas red/)).toBeVisible();
      await expect(page.getByText(/Sin actividades programadas para esta máquina/)).toHaveCount(0);
      await accessible(page);
    });
  });
