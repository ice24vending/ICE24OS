import { expect, test } from "@playwright/test";
import {
  DEMO_COOKIE,
  defaultDemoState,
  encodeDemoState,
} from "../../../apps/private-web/src/server/demo/state";
import { HIDE_DEV_TOOLS, UI_QUALITY } from "../../visual/review-page";
import { seriousViolations } from "../accessibility/axe";

for (const width of [360, 1280]) {
  test(`UXD-25 autoría de opciones por actividad a ${width}, accesibilidad y protección de cambios`, async ({
    page,
    baseURL,
  }, info) => {
    await page.setViewportSize({ width, height: 900 });
    await page.clock.setFixedTime(new Date(UI_QUALITY.demoNow));
    await page.context().addCookies([
      {
        name: DEMO_COOKIE,
        value: encodeDemoState({ ...defaultDemoState(), persona: "platform" }),
        url: baseURL!,
        httpOnly: true,
      },
    ]);
    await page.goto("/ice24/plantillas/51000000-0000-4000-8000-000000000001");
    await expect(page.locator('main:visible[data-page-ready="true"]')).toBeVisible();
    await page
      .locator("summary")
      .filter({ hasText: /^Opciones de ejecución:/ })
      .first()
      .click();
    await page.getByRole("button", { name: "Agregar opciones de ejecución", exact: true }).click();
    for (const section of ["Diagnóstico", "Actividades realizadas", "Pruebas", "Recomendación"]) {
      await page.getByRole("button", { name: `Agregar opción de ${section}`, exact: true }).click();
      const group = page.getByRole("group", { name: `${section} · Opción 1`, exact: true });
      await group
        .getByRole("textbox", { name: "Respuesta ofrecida", exact: true })
        .fill(`Respuesta ficticia de ${section.toLowerCase()}`);
      if (section === "Pruebas")
        await group.getByRole("checkbox", { name: /^Es una anomalía/ }).check();
    }
    await page
      .getByRole("checkbox", { name: "Permitir «Sin recomendaciones adicionales»", exact: true })
      .check();
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
      .toBe(true);
    await page.addStyleTag({ content: HIDE_DEV_TOOLS });
    await page.evaluate(async () => {
      await document.fonts.ready;
      window.scrollTo(0, 0);
    });
    const screenshot = info.outputPath(`uxd25-autoria-${width}.png`);
    await page.screenshot({ path: screenshot, fullPage: true, animations: "disabled" });
    await info.attach(`uxd25-autoria-${width}`, { path: screenshot, contentType: "image/png" });
    expect(await seriousViolations(page)).toEqual([]);
    await page
      .getByRole("link", { name: /^Volver a / })
      .first()
      .click();
    const dialog = page.getByRole("alertdialog", { name: "Tienes cambios sin guardar" });
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(
      page
        .getByRole("group", { name: "Diagnóstico · Opción 1", exact: true })
        .getByRole("textbox", { name: "Respuesta ofrecida", exact: true }),
    ).toHaveValue("Respuesta ficticia de diagnóstico");
  });
}
