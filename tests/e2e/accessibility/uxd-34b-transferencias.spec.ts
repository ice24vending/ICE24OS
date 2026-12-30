import { test, expect } from "@playwright/test";
import { seriousViolations } from "./axe";
import { checkWords, openList, widths } from "./uxd-34";

const path = "/account?pestana=transferencias";
for (const width of widths) {
  test("UXD-34B · Transferencias " + width, async ({ page }) => {
    await openList(page, width, path);
    const current = page.getByLabel("En curso (2)");
    await expect(current).toBeChecked();
    await checkWords(page);
    expect(await seriousViolations(page)).toEqual([]);
    await current.press("ArrowRight");
    await expect(page.getByLabel("Historial (3)")).toBeChecked();
    await checkWords(page);
    expect(await seriousViolations(page)).toEqual([]);
    await page.keyboard.press("Tab");
    const search = page.getByRole("searchbox", { name: "Buscar por folio o máquina" });
    await expect(search).toBeFocused();
    await search.fill("0003");
    await search.press("Enter");
    await expect(page.locator("[data-row-link]")).toHaveCount(2);
    await search.fill("TRF-PN-0003");
    await search.press("Enter");
    await expect(page.locator("[data-row-link]")).toHaveCount(1);
    const link = page.getByRole("link", { name: "Ver detalle TRF-PN-0003" });
    await link.press("Enter");
    const panel = page.getByRole("dialog", { name: "Transferencia TRF-PN-0003" });
    await expect(panel.getByRole("link", { name: "Ejecución" })).toBeVisible();
    expect(await seriousViolations(page)).toEqual([]);
    await expect(page).toHaveURL(/transferencia=TRF-PN-0003/);
    await page.reload();
    await expect(panel.getByRole("link", { name: "Aprobación" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(link).toBeFocused();
    await expect(search).toHaveValue("TRF-PN-0003");
    await link.press("Enter");
    await expect(panel).toBeVisible();
    await page.goBack();
    await expect(link).toBeFocused();
    await expect(search).toHaveValue("TRF-PN-0003");
    await expect(page.getByLabel("Historial (3)")).toBeChecked();
  });
}

for (const detail of [false, true]) {
  test("UXD-34B · Cancelar desde " + (detail ? "detalle" : "lista"), async ({ page }) => {
    await openList(page, 1280, path);
    const link = page.getByRole("link", { name: "Ver detalle TRF-PN-0001" });
    if (detail) await link.press("Enter");
    const container = detail ? page.getByRole("dialog") : page.getByRole("main");
    await container
      .getByRole("button", { name: "Cancelar transferencia TRF-PN-0001" })
      .press("Enter");
    const form = page.getByRole("dialog", { name: /Cancelar transferencia/ });
    await form.getByLabel(/Motivo/).fill("El equipo se conserva en la cuenta");
    await form.getByRole("checkbox").press("Space");
    await form.getByRole("button", { name: "Cancelar transferencia", exact: true }).press("Enter");
    await expect(page.getByLabel("Historial (4)")).toBeChecked();
    await expect(link).toBeFocused();
    await link.press("Enter");
    await expect(page.getByRole("link", { name: "Cancelación" })).toBeVisible();
    await expect(page.getByText("El equipo se conserva en la cuenta")).toBeVisible();
  });
}
