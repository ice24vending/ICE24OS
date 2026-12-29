import { test, expect, type Page } from "@playwright/test";
import { openList } from "./uxd-34";
import { seriousViolations } from "./axe";

async function legible(page: Page) {
  const problems = await page.locator("main:visible").evaluate(async (root) => {
    await document.fonts.ready;
    const errors: string[] = [];
    if (document.documentElement.scrollWidth > innerWidth + 1) errors.push("página");
    const range = document.createRange();
    for (const element of root.querySelectorAll(
      ".demo-plan, .subscription-price, .demo-billing-actions, .subscription-history, .branch-impact, .demo-explanation",
    )) {
      for (const item of [
        element,
        ...element.querySelectorAll("dt,dd,strong,button,td,p,.ids-tag,.ids-table__scroll"),
      ]) {
        if (item.clientWidth && item.scrollWidth > item.clientWidth + 1)
          errors.push(item.textContent!.slice(0, 50));
      }
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (node.parentElement?.closest(".ids-visually-hidden,svg")) continue;
        for (const match of node.textContent!.matchAll(/\S+/gu)) {
          range.setStart(node, match.index);
          range.setEnd(node, match.index + match[0].length);
          const rects = [...range.getClientRects()];
          if (
            rects.length > 1 ||
            rects.some((rect) => rect.left < -1 || rect.right > innerWidth + 1)
          )
            errors.push(match[0]);
        }
      }
    }
    return errors;
  });
  expect(problems).toEqual([]);
}

for (const width of [320, 360, 390, 640, 768, 1280, 1440, 1920]) {
  test("UXD-40A · periodo, renovación y alta a " + width, async ({ page }) => {
    await openList(page, width, "/subscription");
    await expect(page.locator('[data-history-ready="true"]')).toBeVisible();
    await expect(page.locator(".demo-plan dd")).toHaveText(["$1,596.00", "$1,197.00", "$1,197.00"]);
    await expect(page.locator(".demo-plan")).toContainText("4 sucursales facturables");
    await expect(page.locator(".demo-explanation")).toContainText("sin reembolso");
    await legible(page);
    await page.locator(".demo-explanation").evaluate((node) => {
      node.textContent = node.textContent!.repeat(10);
    });
    await legible(page);
    if (width === 1280) {
      await page.addStyleTag({ content: "html { zoom: 2; }" });
      await legible(page);
    }
    await page.goto("/branches/new");
    await expect(page.locator(".branch-impact .demo-amount")).toHaveText([
      "$1,197.00",
      "$1,596.00",
      "$239.40",
    ]);
    await page.getByLabel(/^Nombre/).fill("Sucursal de prueba con un nombre muy largo ".repeat(4));
    await legible(page);
    if (width === 1280) {
      await page.addStyleTag({ content: "html { zoom: 2; }" });
      await legible(page);
    }
    if (width === 640) expect(await seriousViolations(page)).toEqual([]);
  });
}

test("UXD-40A · escenarios, teclado, comprobantes y alta sin Stripe", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("stripe.com") || r.url().includes("/api/subscription"))
      requests.push(r.url());
  });
  await openList(page, 1280, "/subscription");
  for (const [value, amount] of [
    ["two", "$798.00"],
    ["one", "$399.00"],
  ] as const) {
    await expect(page.locator('.demo-panel input[name="returnTo"]')).toHaveValue("/subscription");
    await page.locator(".demo-panel summary").click();
    await page.getByLabel("Ejemplo de cobro").selectOption(value);
    await page.getByRole("button", { name: "Aplicar", exact: true }).click();
    await expect(page.locator(".demo-plan dd")).toHaveText([amount, amount, amount]);
    await expect(page.locator(".subscription-history tbody tr").first()).toContainText(amount);
  }
  await expect(page.locator(".demo-example")).toContainText("1 sucursal con 20 máquinas");
  for (const label of ["Ver plan", "Facturación"]) {
    const button = page.getByRole("button", { name: label, exact: true });
    await button.press("Enter");
    await expect(page.getByRole("dialog")).toContainText("no hay cobros reales");
    await page.keyboard.press("Escape");
    await expect(button).toBeFocused();
  }
  await page.getByRole("button", { name: "Ver comprobantes" }).press("Enter");
  await expect(page.getByRole("heading", { name: "Historial de pagos" })).toBeFocused();
  await expect(page.locator(".subscription-history")).toContainText("ICE24 OS no timbra facturas");
  await page.goto("/branches/new");
  await expect(page.locator('.demo-panel input[name="returnTo"]')).toHaveValue("/branches/new");
  await expect(page.locator(".branch-impact .demo-amount")).toHaveText([
    "$399.00",
    "$798.00",
    "$239.40",
  ]);
  await page.getByLabel(/^Nombre/).fill("Sucursal Jardines");
  await page.getByLabel(/^Dirección/).fill("Av. Central 120");
  await page.getByLabel(/^Latitud/).fill("25.68");
  await page.getByLabel(/^Longitud/).fill("-100.31");
  await page.getByRole("button", { name: "Crear sucursal" }).press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sucursal Jardines");
  await page.goto("/subscription");
  await expect(page.locator(".demo-plan dd")).toHaveText(["$638.40", "$798.00", "$798.00"]);
  await expect(page.locator(".subscription-history tbody tr").first()).toContainText("$239.40");
  expect(requests).toEqual([]);
});

test("UXD-40A · prueba sin renovación y vista sin permiso", async ({ page }) => {
  await openList(page, 390, "/subscription", { account: "bajio" });
  await expect(page.locator(".demo-plan")).toContainText("Estimado mensual al contratar");
  await expect(page.locator(".subscription-card")).toContainText("14 días restantes");
  await expect(page.locator(".subscription-card")).not.toContainText("Próxima renovación");
  await page.goto("/branches/new");
  await expect(page.locator(".branch-impact")).toContainText("al contratar");
  await expect(page.locator(".branch-impact")).not.toContainText("Proporcional");
  await openList(page, 390, "/branches/new", { persona: "admin" });
  await expect(page.locator("main:visible")).not.toContainText("MXN");
  await expect(page.locator(".branch-impact")).toHaveCount(0);
});
