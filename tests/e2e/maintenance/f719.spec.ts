import { test, expect } from "@playwright/test";
import {
  defaultDemoState,
  encodeDemoState,
  DEMO_COOKIE,
} from "../../../apps/private-web/src/server/demo/state";
import { UI_QUALITY, HIDE_DEV_TOOLS } from "../../visual/review-page";
import { seriousViolations } from "../accessibility/axe";

test.beforeEach(async ({ page, context, baseURL }) => {
  await page.clock.setFixedTime(new Date(UI_QUALITY.demoNow));
  await context.addCookies([
    {
      name: DEMO_COOKIE,
      value: encodeDemoState({
        ...defaultDemoState(),
        persona: "technician",
        maintenance: "guided",
      }),
      url: baseURL!,
      httpOnly: true,
    },
  ]);
  const response = await page.goto(
    "/maintenance/work-orders/10000000-0000-4000-8000-0000000007d3/execute",
  );
  expect(response?.headers()["permissions-policy"]).toBe(
    "camera=(), microphone=(self), geolocation=()",
  );
  await expect(page.locator('main:visible[data-page-ready="true"]')).toBeVisible();
  await page.addStyleTag({ content: HIDE_DEV_TOOLS });
});

test("F7-19A las anclas conservan el borrador y atrás pide confirmación", async ({ page }) => {
  const diagnosis = page.locator("#diagnosis");
  await diagnosis.fill("Nota sin guardar");
  const dialog = page.getByRole("alertdialog", { name: "Tienes cambios sin guardar" });
  const before = await page.evaluate(() => window.history.length);
  for (const id of [
    "evidence",
    "section-diagnosis",
    "section-activitiesPerformed",
    "section-tests",
    "section-recommendation",
  ]) {
    await page.locator(`a[href="#${id}"]`).first().click();
    await expect(page).toHaveURL(new RegExp(`#${id}$`));
    expect(await page.evaluate(() => window.history.length)).toBe(before);
    await expect(dialog).toBeHidden();
    await expect(page.locator(`#${id}`)).toBeFocused();
    await expect(page.locator(`#${id}`)).toBeInViewport();
  }
  await page.goBack();
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Seguir editando" }).click();
  await expect(diagnosis).toHaveValue("Nota sin guardar");
});
for (const width of [320, 360, 390, 768, 1280, 1440, 1920]) {
  test(
    "F7-19A recepción por teclado, textos largos y aviso accesible a " + width,
    async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      const name = page.getByRole("textbox", { name: "Nombre de quien recibe" });
      const title = page.getByRole("textbox", { name: "Puesto de quien recibe" });
      const confirm = page.getByRole("button", { name: "Confirmar sin dibujo" });
      await expect(confirm).toBeDisabled();
      await expect(confirm).toHaveAccessibleDescription(
        "Escribe el nombre y el puesto de quien recibe.",
      );
      await expect(page.getByRole("button", { name: /^Dictar / })).toHaveCount(5);
      await expect(
        page.getByRole("button", { name: "Dictar diagnóstico" }),
      ).toHaveAccessibleDescription(/proveedor.*sólo guarda el texto/);
      await name.focus();
      await page.keyboard.insertText("Luz " + "P".repeat(156));
      await page.keyboard.press("Tab");
      await expect(title).toBeFocused();
      await expect(confirm).toHaveAccessibleDescription("Escribe el puesto de quien recibe.");
      await page.keyboard.insertText("E".repeat(160));
      await page.keyboard.press("Tab");
      await expect(confirm).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(page.getByText(/^Firmado por Luz .* · 10:00$/)).toBeVisible();
      const resign = page.getByRole("button", { name: "Volver a firmar" });
      await expect(resign).toBeFocused();
      await expect(page.getByText("Borrar firma")).toHaveCount(0);
      const fits = () =>
        page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
      expect(await fits()).toBe(true);
      await page.keyboard.press("Enter");
      await expect(
        page.getByRole("status").filter({ hasText: "Firma anterior retirada" }),
      ).toBeVisible();
      await expect(confirm).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(resign).toBeFocused();
      await name.fill("Otro nombre");
      await expect(page.getByText(/La firma ya no es válida/)).toBeVisible();
      await page.evaluate(() => window.scrollTo(0, 0));
      expect(await seriousViolations(page)).toEqual([]);
      if (width === 1280) {
        await page.evaluate(() => {
          document.documentElement.style.zoom = "2";
        });
        expect(await fits()).toBe(true);
        await confirm.scrollIntoViewIfNeeded();
        await expect(confirm).toBeInViewport();
      }
    },
  );
}
test("F7-19A un toque no firma, se puede volver a firmar y la referencia verificada persiste", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.getByLabel("Nombre de quien recibe").fill("Luz Prado");
  await page.getByLabel("Puesto de quien recibe").fill("Encargada");
  const canvas = page.getByRole("img", { name: /Dibujo opcional/ });
  await canvas.click();
  await expect(page.getByRole("button", { name: "Guardar firma dibujada" })).toHaveCount(0);
  await page.getByRole("button", { name: "Confirmar sin dibujo" }).click();
  const signed = page.getByText("Firmado por Luz Prado, Encargada · 10:00");
  await expect(signed).toBeVisible();
  await expect(canvas).toHaveCount(0);
  await page.getByRole("button", { name: "Volver a firmar" }).click();
  await canvas.scrollIntoViewIfNeeded();
  const rect = (await canvas.boundingBox())!;
  await page.mouse.move(rect.x + 30, rect.y + 50);
  await page.mouse.down();
  await page.mouse.move(rect.x + 89, rect.y + 24, { steps: 7 });
  await page.mouse.up();
  await expect(signed).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Borrar firma" })).toBeEnabled();
  await page.getByRole("button", { name: "Guardar firma dibujada" }).click();
  await page.getByRole("button", { name: "Subir archivo", exact: true }).click();
  await page.getByRole("button", { name: /Consultar estado/ }).click();
  await expect(signed).toBeVisible();
  const image = page.getByRole("img", { name: "Firma guardada de quien recibe" });
  await expect(image).toBeVisible();
  const png = (await image.getAttribute("src"))!;
  await expect(page.getByText("Firma subida y verificada.")).toBeVisible();
  await expect(canvas).toHaveCount(0);
  await expect(page.getByText("Borrar firma")).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
    true,
  );
  await page.getByRole("button", { name: "Guardar borrador", exact: true }).click();
  await expect(page.getByText("Borrador guardado en el servidor.")).toBeVisible();
  await page.reload();
  await expect(signed).toBeVisible();
  await expect(page.getByText("Firma subida y verificada.")).toBeVisible();
  // Demo storage discards bytes. Simulate only the authorized download on reopening.
  const download = new URL("/firma-ficticia.png", page.url()).href;
  await page.route("**/api/files/*/download", (route) =>
    route.fulfill({
      json: { url: download, expiresAt: "2026-10-20T16:15:00.000Z" },
    }),
  );
  let bytes = Buffer.from(png.split(",")[1]!, "base64");
  await page.route(download, (route) => route.fulfill({ contentType: "image/png", body: bytes }));
  await page.reload();
  await expect(image).toHaveAttribute("src", png);
  bytes = Buffer.from("otra versión");
  await page.reload();
  await expect(
    page.getByText("La imagen de la firma no está disponible para consulta."),
  ).toBeVisible();
  await expect(image).toHaveCount(0);
  await expect(signed).toBeVisible();
});

test("F7-19A dictado simulado respeta cambios en los cinco campos y el límite de seguimiento", async ({
  page,
}) => {
  await page.evaluate(() => {
    class Speech {
      lang = "";
      interimResults = true;
      onresult!: (event: { resultIndex: number; results: { transcript: string }[][] }) => void;
      onend!: () => void;
      start() {
        if (this.lang !== "es-MX" || this.interimResults) throw Error("Configuración de voz");
      }
      abort() {}
      stop() {
        this.onresult({ resultIndex: 0, results: [[{ transcript: "voz ficticia" }]] });
        this.onend();
      }
    }
    Object.defineProperty(window, "SpeechRecognition", { value: Speech, configurable: true });
  });
  for (const [id, label] of [
    ["diagnosis", "diagnóstico"],
    ["activitiesPerformed", "actividades realizadas"],
    ["tests", "pruebas realizadas"],
    ["recommendation", "recomendación"],
    ["followup", "seguimiento"],
  ] as const) {
    const input = page.locator("#" + id);
    const typed = id === "followup" ? "x".repeat(3996) : "Texto escrito durante el dictado";
    await input.fill("Nota anterior");
    await page.getByRole("button", { name: "Dictar " + label, exact: true }).click();
    await input.fill(typed);
    await page.getByRole("button", { name: "Detener dictado" }).click();
    await expect(input).toHaveValue(
      (typed + " voz ficticia").slice(0, id === "followup" ? 4000 : 8000),
    );
  }
  await expect(page.getByText(/Límite de caracteres alcanzado/)).toBeVisible();
});
