import { test, expect } from "@playwright/test";
import { checkWords, openList, revealFilters, widths } from "./uxd-34";
for (const width of widths) {
  test("UXD-34 · Archivos " + width, async ({ page }) => {
    await openList(page, width, "/files");
    await expect(page.locator(".file-workspace")).not.toHaveAttribute("aria-busy", "true");
    const rows = page.locator(".file-list tbody tr");
    await expect(rows).toHaveCount(8);
    await checkWords(page);
    const positions = await rows.evaluateAll((items) =>
      items.flatMap((row) => {
        const [primary, secondary] = row.querySelectorAll("button");
        if (!primary || !secondary) return [];
        const rect = primary.getBoundingClientRect(),
          other = secondary.getBoundingClientRect();
        return [[rect.left, other.left, other.top - rect.top]];
      }),
    );
    expect(positions.length).toBeGreaterThan(2);
    expect(new Set(positions.map((p) => p.join())).size).toBe(1);
    await revealFilters(page, width);
    await page.getByLabel("Tipo", { exact: true }).selectOption("image/jpeg");
    await page.getByLabel("Alcance", { exact: true }).selectOption("machine");
    await page.getByLabel("Estado", { exact: true }).selectOption("processing");
    const search = page.getByLabel("Buscar por nombre");
    await search.fill("CONDENSADOR");
    await search.press("Enter");
    await expect(page.getByRole("button", { name: "Quitar Nombre: CONDENSADOR" })).toBeVisible();
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText("Consultar estado");
    await expect(rows.first()).not.toContainText("Descargar");
    const detail = rows.first().getByRole("button", { name: /Ver detalles/ });
    await rows.first().locator(".file-name").click();
    await expect(page.locator(".ids-panel__title, .ids-dialog__title").first()).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(detail).toBeFocused();
    await expect(search).toHaveValue("CONDENSADOR");
    await expect(
      page
        .getByRole("group", { name: "Filtros activos" })
        .getByRole("button", { name: /^Quitar / }),
    ).toHaveCount(4);
    await checkWords(page);
    await page.getByRole("button", { name: "Limpiar filtros" }).click();
    await expect(rows).toHaveCount(8);
  });
}
