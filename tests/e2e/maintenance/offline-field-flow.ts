import { expect, type Page } from "@playwright/test";
import {
  DEMO_COOKIE,
  defaultDemoState,
  encodeDemoState,
} from "../../../apps/private-web/src/server/demo/state";
import { UI_QUALITY } from "../../visual/review-page";
import { seriousViolations } from "../accessibility/axe";
import { demoIds } from "../../../apps/private-web/src/server/demo/fixtures";
import { demoGuidedExecutionDefinition } from "../../../apps/private-web/src/server/demo/work-order-fixtures";
import { fillGuidedExecution, expectGuidedExecutionRetained } from "./guided-execution-flow";
export async function offlineFieldFlow(
  page: Page,
  baseURL: string,
  onStep?: (label: string) => Promise<void>,
  options: {
    conflict?: boolean;
    lostResponse?: boolean;
    intermittent?: boolean;
    stopAfterQueue?: boolean;
    guided?: boolean;
    drawn?: boolean;
  } = {},
) {
  const context = page.context();
  const state = {
    ...defaultDemoState(),
    persona: "technician" as const,
    ...(options.conflict ? { maintenance: "conflict" as const } : {}),
    ...(options.guided ? { maintenance: "guided" as const } : {}),
  };
  await page.clock.setFixedTime(new Date(UI_QUALITY.demoNow));
  await context.addCookies([
    {
      name: DEMO_COOKIE,
      value: encodeDemoState(state),
      url: baseURL!,
      httpOnly: true,
    },
  ]);
  const id = demoIds.job(2003);
  await page.goto(new URL(`/maintenance/work-orders/${id}/execute`, baseURL).href);
  await expect(page.locator('main:visible[data-page-ready="true"]')).toBeVisible();
  await onStep?.("1. Descargar la orden antes de salir a campo");
  await page.getByRole("button", { name: "Descargar para trabajar sin conexión" }).click();
  await expect(page.getByRole("link", { name: "Abrir orden descargada" })).toBeVisible();
  await page.getByRole("link", { name: "Abrir orden descargada" }).click();
  await expect(page.getByRole("heading", { name: "Trabajo en campo" })).toBeVisible();
  await context.setOffline(true);
  await onStep?.("2. Sin internet: capturar ejecución y evidencia");
  let guided: Awaited<ReturnType<typeof fillGuidedExecution>> | undefined;
  if (options.guided) {
    await expect(page.locator('main:visible input[type="checkbox"]:checked')).toHaveCount(0);
    guided = await fillGuidedExecution(page, demoGuidedExecutionDefinition);
  } else {
    await page.getByRole("button", { name: /Revisar.*cierre/ }).click();
    await page.getByRole("link", { name: "Completa diagnóstico." }).click();
    await expect(page.getByRole("textbox", { name: /^Diagnóstico/ })).toBeFocused();
    await expect(page).toHaveURL(/offline-work\.html/);
    for (const label of [
      "Diagnóstico",
      "Actividades realizadas",
      "Pruebas realizadas",
      "Recomendación",
    ]) {
      await page
        .getByRole("textbox", { name: new RegExp(`^${label}`) })
        .fill("Revisión técnica realizada en campo");
      if (options.intermittent) {
        await expect(
          page
            .getByRole("region", { name: "Estado del trabajo local" })
            .getByText("Guardado en este dispositivo", { exact: true }),
        ).toBeVisible();
        await context.setOffline(false);
        await page.reload();
        await context.setOffline(true);
        await expect(page.getByRole("textbox", { name: new RegExp(`^${label}`) })).toHaveValue(
          "Revisión técnica realizada en campo",
        );
      }
    }
  }
  await page.getByLabel("Desconectar la alimentación", { exact: false }).check();
  await page.getByLabel("Inspeccionar el filtro", { exact: false }).check();
  await page.getByLabel("Temperatura de salida (°C)").fill("2");
  await page.getByLabel("Lote del filtro").fill("LOT-OFFLINE");
  await page.getByLabel("Nombre de quien recibe").fill("Luz Prado");
  await page.getByLabel("Puesto de quien recibe").fill("Encargada");
  if (options.drawn) {
    const canvas = page.getByRole("img", { name: /Dibujo opcional/ });
    const draw = async (endY: number) => {
      await canvas.scrollIntoViewIfNeeded();
      const box = (await canvas.boundingBox())!;
      await page.mouse.move(box.x + 20, box.y + 30);
      await page.mouse.down();
      await page.mouse.move(box.x + 82, box.y + endY, { steps: 8 });
      await page.mouse.up();
      await page.getByRole("button", { name: "Guardar firma dibujada" }).click();
      await expect(page.getByText("Firmado por Luz Prado, Encargada · 10:00")).toBeVisible();
      await expect(
        page.getByText("Firma guardada en este dispositivo. Pendiente de subir y verificar."),
      ).toBeVisible();
      await expect(page.getByRole("img", { name: "Firma guardada de quien recibe" })).toBeVisible();
      await expect(canvas).toHaveCount(0);
    };
    await draw(15);
    await page.getByRole("button", { name: "Volver a firmar" }).click();
    await expect(page.getByLabel("Nombre de quien recibe")).toHaveValue("Luz Prado");
    await expect(page.getByLabel("Puesto de quien recibe")).toHaveValue("Encargada");
    await expect(page.getByText(/Firma anterior retirada/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Confirmar sin dibujo" })).toBeEnabled();
    await expect(page.getByText("Borrar firma")).toHaveCount(0);
    await draw(55);
  } else await page.getByRole("button", { name: "Confirmar sin dibujo" }).click();
  const png = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 20;
    c.getContext("2d")!.fillRect(0, 0, 20, 20);
    return c.toDataURL("image/png").split(",")[1]!;
  });
  for (const label of ["Foto antes", "Foto después"]) {
    await page.getByLabel(`${label} · mínimo 1`, { exact: true }).setInputFiles({
      name: "foto.png",
      mimeType: "image/png",
      buffer: Buffer.from(png, "base64"),
    });
  }
  await expect(page.getByText("Foto y original guardados", { exact: false })).toHaveCount(2);
  if (guided) await page.getByRole("button", { name: "Guardar borrador", exact: true }).click();
  // An already-started sync can finish after the network is removed and replace the
  // save caption with its transport result. Both messages confirm local persistence;
  // the reload below still verifies the actual stored fields and closure evidence.
  await expect(
    page
      .getByRole("region", { name: "Estado del trabajo local" })
      .getByText(
        /^(Guardado en este dispositivo|No fue posible conectar con el servidor\. Tus cambios siguen guardados en este dispositivo\.)$/,
      ),
  ).toBeVisible();
  expect(await seriousViolations(page)).toEqual([]);
  await page.reload();
  await onStep?.("3. Recargar sin red: el trabajo sigue guardado");
  await expect(page.getByLabel("Lote del filtro")).toHaveValue("LOT-OFFLINE");
  await expect(page.getByLabel("Temperatura de salida (°C)")).toHaveValue("2");
  if (options.drawn) {
    await expect(page.getByRole("img", { name: "Firma guardada de quien recibe" })).toBeVisible();
    await expect(page.getByText("Firmado por Luz Prado, Encargada · 10:00")).toBeVisible();
    await expect(
      page.getByText("Firma guardada en este dispositivo. Pendiente de subir y verificar."),
    ).toBeVisible();
  }
  if (guided) await expectGuidedExecutionRetained(page, guided);
  const overflow = await page.evaluate(() =>
    [...document.querySelectorAll("body *")]
      .filter((el) => el.getBoundingClientRect().right > innerWidth + 1)
      .map((el) => ({
        tag: el.tagName,
        class: el.className,
        width: el.getBoundingClientRect().width,
        right: el.getBoundingClientRect().right,
      }))
      .slice(0, 15),
  );
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    JSON.stringify(overflow),
  ).toBe(true);
  expect(await seriousViolations(page)).toEqual([]);
  await page.getByRole("button", { name: /Revisar.*cierre/ }).click();
  await page.getByRole("button", { name: "Confirmar cierre" }).click();
  await onStep?.("4. Cierre guardado localmente; todavía no está confirmado por el servidor");
  await expect(
    page.getByText("Cierre guardado en este dispositivo.", { exact: false }),
  ).toBeVisible();
  if (options.stopAfterQueue) return;
  let count = 0,
    closes = 0;
  page.on("request", (r) => {
    if (r.url().endsWith("/api/files/upload-sessions")) count++;
    if (r.url().endsWith("/api/synchronization/operations")) closes++;
  });
  if (options.lostResponse) {
    let lost = false;
    await context.route("**/api/synchronization/operations", async (route) => {
      if (lost) return route.continue();
      lost = true;
      await route.fetch(); // Server commits; only the response is lost.
      await route.abort("connectionreset");
      await page.clock.setFixedTime(new Date(Date.parse(UI_QUALITY.demoNow) + 30_000));
    });
  }
  if (options.guided && options.conflict) {
    // The downloaded snapshot stays guided while a concurrent server write is provoked.
    await context.addCookies([
      {
        name: DEMO_COOKIE,
        value: encodeDemoState({ ...state, maintenance: "conflict" }),
        url: baseURL,
        httpOnly: true,
      },
    ]);
  }
  await context.setOffline(false);
  await onStep?.("5. Recuperar señal: subir y verificar fotos antes de cerrar");
  if (options.conflict) {
    await expect(page.getByText("Sincronización: Conflicto", { exact: true }).first()).toBeVisible({
      timeout: 45_000,
    });
    await page.getByRole("link", { name: "Centro de sincronización" }).click();
    await page.getByRole("button", { name: /Revisar conflicto/ }).click();
    await expect(page.getByText(/Modo consulta: solicita/)).toBeVisible();
    await onStep?.("6. El técnico consulta ambas versiones; no puede imponer una resolución");
    await context.addCookies([
      {
        name: DEMO_COOKIE,
        value: encodeDemoState({ ...state, persona: "owner" }),
        url: baseURL,
        httpOnly: true,
      },
    ]);
    await page.reload();
    await page.getByRole("button", { name: /Revisar conflicto/ }).click();
    await page.getByRole("combobox", { name: "Resolución", exact: true }).selectOption("local");
    await page
      .getByLabel("Motivo", { exact: true })
      .fill("Evidencia de campo revisada con el técnico");
    await page.getByRole("button", { name: "Revisar resolución" }).click();
    await page.getByRole("button", { name: "Confirmar resolución", exact: true }).click();
    await expect(page.getByText(/Resuelta: Evidencia de campo/)).toBeVisible();
    expect(await seriousViolations(page)).toEqual([]);
    await onStep?.("7. Administrador confirma con motivo; originales conservados");
    if (guided) {
      await page.goto(new URL(`/maintenance/work-orders/${id}/review`, baseURL).href);
      await expect(page.locator('main:visible[data-page-ready="true"]')).toBeVisible();
      await expectGuidedExecutionRetained(page, guided);
      if (options.drawn) {
        await expect(page.getByText("Firmado por Luz Prado, Encargada · 10:00")).toBeVisible();
        await expect(page.getByText("Firma subida y verificada.")).toBeVisible();
      }
      await expect(page.getByRole("heading", { name: "Versiones conservadas" })).toBeVisible();
    }
    return;
  }
  await expect(page.getByText("Cierre sincronizado.", { exact: false })).toBeVisible({
    timeout: 45_000,
  });
  expect(count).toBe(options.drawn ? 3 : 2);
  if (options.drawn) await expect(page.getByText("Firma subida y verificada.")).toBeVisible();
  expect(closes).toBe(options.lostResponse ? 2 : 1);
  expect(await seriousViolations(page)).toEqual([]);
  await page.goto(new URL(`/maintenance/work-orders/${id}`, baseURL).href);
  await expect(page.getByText("Completado", { exact: true }).first()).toBeVisible();
  await onStep?.("6. Completado: una sola ejecución registrada");
  if (options.drawn) {
    await page.goto(new URL(`/maintenance/work-orders/${id}/review`, baseURL).href);
    await expect(page.getByText("Firmado por Luz Prado, Encargada · 10:00")).toBeVisible();
    await expect(page.getByText("Firma subida y verificada.")).toBeVisible();
  }
  if (guided) {
    await page.goto(new URL(`/maintenance/work-orders/${id}/review`, baseURL).href);
    await expect(page.locator('main:visible[data-page-ready="true"]')).toBeVisible();
    await expectGuidedExecutionRetained(page, guided);
    await expect(
      page.getByRole("checkbox", { name: "Sin recomendaciones adicionales", exact: true }),
    ).toBeChecked();
    await expect(page.getByRole("heading", { name: "Versiones conservadas" })).toBeVisible();
  }
}
