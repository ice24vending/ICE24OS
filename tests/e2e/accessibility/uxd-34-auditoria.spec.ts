import { test, expect } from "@playwright/test";
import { checkWords, openList, revealFilters, widths } from "./uxd-34";
for (const width of widths) {
  test("UXD-34 · Auditoría " + width, async ({ page }) => {
    await openList(page, width, "/audit");
    await expect(page.getByRole("heading", { name: "Eventos de auditoría" })).toBeVisible();
    await expect(page.locator(".audit-events th")).toHaveText([
      "Fecha",
      "Actor",
      "Acción",
      "Entidad",
      "Resultado",
      "Detalle",
    ]);
    const times = await page
      .locator(".audit-date")
      .evaluateAll((items) => items.map((item) => Date.parse(item.getAttribute("datetime")!)));
    expect(times.length).toBeGreaterThan(1);
    expect(times).toEqual([...times].sort((a, b) => b - a));
    await checkWords(page);
    await revealFilters(page, width);
    const search = page.getByLabel("Buscar acción o entidad", { exact: true });
    await search.fill("archivo subido");
    await search.press("Enter");
    await expect(page).toHaveURL(/search=archivo\+subido/);
    const link = page.locator(".audit-events [data-row-link]").first();
    await expect(link).toContainText("Archivo subido");
    await link.press("Enter");
    await page.getByRole("link", { name: "Volver a auditoría" }).click();
    await expect(link).toBeFocused();
    await expect(search).toHaveValue("archivo subido");
    await revealFilters(page, width);
    await search.fill("%");
    await search.press("Enter");
    const empty = page.locator(".audit-events tr.ids-table__row--message");
    await expect(empty).toContainText("No hay eventos");
    if (width < 768)
      expect(
        await empty.evaluate(
          (row) => row.querySelector("td")!.firstElementChild!.getBoundingClientRect().width,
        ),
      ).toBeGreaterThan(width * 0.6);
    await checkWords(page);
  });
}
