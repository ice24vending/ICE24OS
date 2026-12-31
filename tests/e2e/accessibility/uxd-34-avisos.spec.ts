import { test, expect } from "@playwright/test";
import { checkWords, openList, widths } from "./uxd-34";
for (const width of widths) {
  test("UXD-34 · Avisos " + width, async ({ page }) => {
    await openList(page, width, "/notifications", { maintenance: "alert-announcement" });
    const cards = page.locator(".alert-row");
    await expect(cards).toHaveCount(3);
    const positions = await cards.evaluateAll(async (nodes) => {
      await document.fonts.ready;
      return nodes.map((node) => ({
        top: node.getBoundingClientRect().top,
        action: node.querySelector("a")!.getBoundingClientRect().bottom,
      }));
    });
    const columns = width >= 1280 ? 3 : width >= 768 ? 2 : 1;
    const firstRow = positions.filter((item) => item.top === positions[0]!.top);
    expect(firstRow).toHaveLength(columns);
    expect(new Set(firstRow.map((item) => item.action)).size).toBe(1);
    // A long message stays compact and cannot push a sibling out of the viewport.
    const message = cards.first().locator(".alert-row-message");
    const lines = await message.evaluate(async (node) => {
      await document.fonts.ready;
      node.textContent = "La máquina requiere una revisión de la conexión del depósito. ".repeat(
        16,
      );
      return node.clientHeight / parseFloat(getComputedStyle(node).lineHeight);
    });
    expect(lines).toBe(2);
    await expect(cards.first().locator(".alert-row-pinned")).toContainText("Fijada");
    await expect(cards.last().locator(".alert-attention")).toContainText("Resuelto");
    await checkWords(page);
    const sort = page.getByLabel("Ordenar por");
    await expect(sort.locator("option:checked")).toHaveText("Fecha · recientes primero");
    await sort.selectOption("oldest");
    await expect(page.locator(".alert-workspace")).not.toHaveAttribute("aria-busy", "true");
    await expect(cards.last().locator(".alert-row-pinned")).toContainText("Fijada");
    await page.getByRole("radio", { name: "Tarjetas" }).press("ArrowLeft");
    await expect(page.getByRole("radio", { name: "Tabla" })).toBeChecked();
    await checkWords(page);
    await page.getByLabel("Filtrar avisos").selectOption("no-enteradas");
    const rows = page.locator(".alert-table tbody tr");
    await expect(rows).toHaveCount(2);
    const row = rows.first().locator("[data-row-link]");
    const id = await row.getAttribute("id");
    await row.press("Enter");
    if (width >= 1280) {
      await expect(page.getByRole("heading", { name: "Detalle del aviso" })).toBeFocused();
      await page.keyboard.press("Escape");
    } else {
      await page.getByRole("link", { name: "Volver a avisos" }).click();
    }
    await expect(page.locator("#" + id)).toBeFocused();
    await expect(sort).toHaveValue("oldest");
    await expect(page.getByLabel("Filtrar avisos")).toHaveValue("no-enteradas");
    await expect(page.getByRole("radio", { name: "Tabla" })).toBeChecked();
  });
}
