import { expect, test, type Page } from "@playwright/test";
import { UI_QUALITY, UI_QUALITY_BASES, useReviewState } from "../../visual/review-page";
import { REVIEW_ROUTES, type ReviewState } from "../../visual/ux-review.routes";
import { DEMO_ACCOUNTS } from "../../../apps/private-web/src/server/demo/fixtures";
import { seriousViolations } from "./axe";

const route = REVIEW_ROUTES.find((item) => item.id === "maquinas")!;
const normal: ReviewState = { id: "normal", label: "Normal" };
const machine = DEMO_ACCOUNTS.polar.machines[0]!;
// The demo binds Archivos' third fixture to the third machine.
const fileMachine = DEMO_ACCOUNTS.polar.machines[2]!;

async function open(page: Page, path: string, width: number) {
  await page.setViewportSize({ width, height: 1000 });
  await page.clock.setFixedTime(new Date(UI_QUALITY.demoNow));
  await useReviewState(page.context(), route, normal, UI_QUALITY_BASES.web);
  await page.goto(path);
  await expect(page.locator("main#main-content")).toHaveAttribute("data-page-ready", "true");
}
const noPageOverflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

test.describe("UXD-19 · ajustes integrales", () => {
  test("N3: Frecuencias en edición da a acciones y avisos el ancho de la tarjeta a 768", async ({
    page,
  }) => {
    await open(page, `/machines/${machine.id}`, 768);
    await page.getByRole("tab", { name: "Frecuencias y alertas", exact: true }).click();
    const cards = page.locator(".machine-frequencies .ids-table__row");
    await expect(cards.first()).toBeVisible();
    const sizes = await cards.evaluateAll((rows) =>
      rows.map((row) => ({
        card: row.getBoundingClientRect().width,
        actions:
          row.querySelector(".machine-frequency-actions")?.getBoundingClientRect().width ?? 0,
        warnings: [...row.querySelectorAll(".config-warning")].map(
          (warning) => warning.getBoundingClientRect().width,
        ),
      })),
    );
    for (const size of sizes) {
      expect(size.actions, "forms span the card").toBeGreaterThan(size.card * 0.8);
      for (const warning of size.warnings) expect(warning).toBeGreaterThan(200);
    }
    // Original/adjusted frequency, source and warranty warning are all still stated.
    const first = cards.first();
    for (const label of ["Frecuencia de fábrica", "Frecuencia ajustada", "Alertas configuradas"])
      await expect(first.locator(`td[data-label="${label}"]`)).toBeVisible();
    const summary = first.locator("summary").first();
    await summary.focus();
    await expect(summary).toBeInViewport({ ratio: 1 });
    expect(await noPageOverflow(page)).toBe(true);
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("N4: los campos de la ficha usan el borde de control", async ({ page }) => {
    await open(page, `/machines/${machine.id}`, 1280);
    await page.getByRole("button", { name: "Editar máquina" }).click();
    const form = page.getByRole("form", { name: "Editar máquina" });
    const input = form.locator("input:not([type=checkbox]):not([type=hidden])").first();
    const control = await page.evaluate(() => {
      const probe = document.createElement("span");
      probe.style.color = "var(--color-border-control)";
      document.body.append(probe);
      const value = getComputedStyle(probe).color;
      probe.remove();
      return value;
    });
    expect(await input.evaluate((el) => getComputedStyle(el).borderTopColor)).toBe(control);
  });

  test("N12: Usuarios y Transferencias se leen y operan a 768", async ({ page }) => {
    await open(page, "/account", 768);
    await page.getByRole("button", { name: "Usuarios", exact: true }).click();
    const users = page.getByRole("table", { name: "Usuarios de la cuenta" });
    await expect(users).toBeVisible();
    // Whole words: no word is split across lines (no «Administr-ador»). Hyphenated folios may
    // break at their hyphen, and an email at the «@» opportunity.
    const broken = await users.locator("td").evaluateAll((cells) =>
      cells.flatMap((cell) => {
        const split: string[] = [];
        const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          const text = node.textContent ?? "";
          for (const match of text.matchAll(/[^\s·,@-]+/gu)) {
            const range = document.createRange();
            range.setStart(node, match.index);
            range.setEnd(node, match.index + match[0].length);
            const lines = new Set([...range.getClientRects()].map((rect) => Math.round(rect.top)));
            if (lines.size > 1) split.push(match[0]);
          }
        }
        return split;
      }),
    );
    expect(broken).toEqual([]);
    await page.getByRole("button", { name: "Transferencias", exact: true }).click();
    const cancel = page.getByRole("button", { name: /^Cancelar transferencia/ });
    await expect(cancel).toBeVisible();
    await expect(cancel).toBeInViewport({ ratio: 1 });
    const clipped = await cancel.evaluate((button) => {
      const box = button.getBoundingClientRect();
      const scroller = button.closest(".ids-table__scroll")!.getBoundingClientRect();
      return box.right > scroller.right + 1 || box.left < scroller.left - 1;
    });
    expect(clipped, "«Cancelar» is not cut by the table's local scroll").toBe(false);
    await cancel.focus();
    await expect(cancel).toBeInViewport({ ratio: 1 });
    expect(await noPageOverflow(page)).toBe(true);
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("C: Solicitudes ofrece el control de archivo en español aunque el navegador esté en inglés", async ({
    browser,
  }) => {
    const context = await browser.newContext({
      locale: "en-US",
      timezoneId: "America/Mexico_City",
    });
    const page = await context.newPage();
    await open(page, "/machines", 1280);
    await page.getByRole("button", { name: "Solicitudes", exact: true }).click();
    const picker = page.locator(".request-document .file-picker");
    await expect(picker.getByRole("button", { name: "Seleccionar archivo" })).toBeVisible();
    await expect(picker.getByText("Ningún archivo seleccionado")).toBeVisible();
    await expect(page.getByLabel("Documento o fotografía")).toHaveAttribute("type", "file");
    await expect(page.getByText("PDF, JPEG o PNG, máximo 5 MiB.")).toBeVisible();
    // No visible native «Choose File» control remains.
    const native = await page
      .locator(".request-document input[type=file]")
      .evaluate((input) => input.getBoundingClientRect().width);
    expect(native).toBeLessThanOrEqual(1);
    await page.locator(".request-document input[type=file]").setInputFiles({
      name: "factura.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4"),
    });
    await expect(picker.getByText("factura.pdf")).toBeVisible();
    expect(await seriousViolations(page)).toEqual([]);
    await context.close();
  });

  test("N6/N7: Archivos nombra cada recurso y muestra la carga en la zona de la cuenta", async ({
    page,
  }) => {
    await open(page, "/files", 1280);
    const table = page.getByRole("table", { name: "Documentos y evidencias de la cuenta" });
    await expect(
      table.getByText(`Máquina ${fileMachine.code} · ${fileMachine.name}`).first(),
    ).toBeVisible();
    await expect(table.getByText(/Máquina c0000000/)).toHaveCount(0);
    await expect(table.getByText(`Cuenta ${DEMO_ACCOUNTS.polar.name}`)).toBeVisible();
    await table
      .getByRole("button", { name: /^Ver detalles/u })
      .first()
      .click();
    const panel = page.locator(".ids-panel");
    await expect(panel.getByText(/\(Ciudad de México\)/u)).toBeVisible();
    await panel.getByText("Identificadores técnicos").click();
    await expect(panel.getByText("Cargado (UTC, soporte)")).toBeVisible();
  });

  test("N7: Auditoría informa la zona de lectura de fechas y filtros", async ({ page }) => {
    await open(page, "/audit", 1280);
    await expect(page.locator("#audit-zone")).toHaveText(
      "Fechas y filtros en la zona de la cuenta: Ciudad de México (America/Mexico_City).",
    );
    await expect(page.getByLabel("Desde")).toHaveAttribute("aria-describedby", /audit-zone/);
    await page.getByLabel("Desde").fill("2026-10-19");
    await page.getByLabel("Hasta").fill("2026-10-19");
    await expect(page).toHaveURL(/from=2026-10-19&to=2026-10-19/);
    const dates = await page.locator(".audit-date").allTextContents();
    for (const date of dates) expect(date).toMatch(/^19\/10\/26/u);
  });

  test("N10: el detalle de Sucursal no repite el encabezado de sus tablas", async ({ page }) => {
    await open(page, `/branches/${DEMO_ACCOUNTS.polar.branches[0]!.id}`, 768);
    const table = page.getByRole("table", { name: "Máquinas de la sucursal" });
    await expect(table).toBeAttached();
    await expect(table.locator("caption")).toHaveClass(/ids-visually-hidden/);
    await expect(page.getByRole("heading", { name: "Máquinas de la sucursal" })).toHaveCount(1);
  });

  test("10: Componentes usa el Select común con letra de 16 px", async ({ page }) => {
    await open(page, "/account", 1440);
    await page.getByRole("button", { name: "Componentes y frecuencias", exact: true }).click();
    const model = page.getByRole("combobox", { name: "Modelo", exact: true });
    await expect(model).toHaveClass(/ids-input/);
    expect(await model.evaluate((el) => getComputedStyle(el).fontSize)).toBe("16px");
  });
});
