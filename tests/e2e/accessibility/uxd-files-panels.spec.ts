import { expect, test, type Page } from "@playwright/test";
import { UI_QUALITY, UI_QUALITY_BASES, useReviewState } from "../../visual/review-page";
import { REVIEW_ROUTES, type ReviewState } from "../../visual/ux-review.routes";
import { seriousViolations } from "./axe";

const route = REVIEW_ROUTES.find((item) => item.id === "archivos")!;
const owner: ReviewState = { id: "normal", label: "Dueño" };
const UNAVAILABLE = "No disponible en la demostración.";

async function open(page: Page, path = "/files", state = owner) {
  await page.clock.setFixedTime(new Date(UI_QUALITY.demoNow));
  await useReviewState(page.context(), route, state, UI_QUALITY_BASES.web);
  await page.goto(path);
  await expect(page.locator("main:visible")).toHaveCount(1);
}
const fits = (page: Page) =>
  expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
    .toBe(true);

test.describe("UXD-24 · Archivos", () => {
  for (const { width, zoom } of [
    { width: 360, zoom: 1 },
    { width: 768, zoom: 1 },
    { width: 1280, zoom: 1 },
    { width: 1280, zoom: 2 },
    { width: 1920, zoom: 1 },
  ])
    test(`detalles, descarga y carga a ${width} y zoom ${zoom}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await open(page);
      if (zoom === 2)
        await page.evaluate(() => {
          document.documentElement.style.zoom = "2";
        });
      const row = page.locator(".file-list tbody tr").filter({ hasText: "Descargar" }).first();
      const details = row.getByRole("button", { name: /^Ver detalles/u });
      await details.click();
      const title = page.locator(".ids-panel__title, .ids-dialog__title").first();
      await expect(title).toBeVisible();
      await fits(page);
      expect(await seriousViolations(page)).toEqual([]);
      const modal = page.locator(".ids-dialog");
      // A consult panel leaves the list usable on desktop; below that it is a sheet.
      await expect(modal).toHaveCount(width >= 1024 ? 0 : 1);
      await page.keyboard.press("Escape");
      await expect(title).toHaveCount(0);
      await expect(details).toBeFocused();

      await row.getByRole("button", { name: /^Descargar/u }).click();
      await expect(row.getByText(UNAVAILABLE)).toBeVisible();

      const trigger = page.getByRole("button", { name: "Subir archivo", exact: true });
      await trigger.click();
      const dialog = page.getByRole("dialog", { name: "Subir archivo privado" });
      await dialog.getByLabel("Archivo a subir").setInputFiles({
        name: "evidencia-ficticia-con-un-nombre-muy-largo-para-comprobar-el-ajuste.png",
        mimeType: "image/png",
        buffer: Buffer.from("89504e470d0a1a0a", "hex"),
      });
      await fits(page);
      expect(await seriousViolations(page)).toEqual([]);
      await page.keyboard.press("Escape");
      await expect(trigger).toBeFocused();
      await trigger.click();
      await expect(dialog.getByText(/^evidencia-ficticia/u)).toBeVisible();
      await dialog.getByLabel("Propósito", { exact: true }).selectOption("equipment_evidence");
      await dialog.getByRole("button", { name: "Subir archivo" }).click();
      await expect(dialog.getByText(UNAVAILABLE)).toBeVisible();
    });

  test("la carga en curso no se puede cerrar y un fallo de red conserva el archivo", async ({
    page,
  }) => {
    await open(page);
    let drop = () => undefined as void;
    const held = new Promise<void>((resolve) => (drop = resolve));
    await page.route("**/api/files/upload-sessions", async (request) => {
      await held;
      await request.abort();
    });
    await page.getByRole("button", { name: "Subir archivo", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Subir archivo privado" });
    await dialog.getByLabel("Propósito", { exact: true }).selectOption("equipment_evidence");
    await dialog.getByLabel("Archivo a subir").setInputFiles({
      name: "ficticio.png",
      mimeType: "image/png",
      buffer: Buffer.from("89504e470d0a1a0a", "hex"),
    });
    await dialog.getByRole("button", { name: "Subir archivo" }).click();
    await expect(dialog.getByText(/No puedes cerrar este panel/u)).toBeVisible();
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeVisible();
    drop();
    await expect(dialog.getByRole("button", { name: "Cerrar" })).toBeVisible();
    await expect(dialog.getByText("ficticio.png")).toBeVisible();
  });

  test("la demostración no ofrece configurar la aplicación autenticadora", async ({ page }) => {
    await open(page, "/access/mfa");
    await expect(page.getByText(/No disponible en la demostración/u)).toBeVisible();
    await expect(page.locator("main form")).toHaveCount(0);
    expect(await seriousViolations(page)).toEqual([]);
  });
});
