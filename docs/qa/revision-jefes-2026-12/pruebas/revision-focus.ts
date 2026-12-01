import { chromium } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { REVIEW_ROUTES } from "../../../../tests/visual/ux-review.routes";
import {
  useReviewState,
  openReviewState,
  UI_QUALITY_BASES,
  UI_QUALITY,
  REVIEW_CONTEXT,
  HIDE_DEV_TOOLS,
} from "../../../../tests/visual/review-page";

const out = resolve("docs/qa/revision-jefes-2026-12");
await mkdir(resolve(out, "capturas"), { recursive: true });
await mkdir(resolve(out, "mediciones"), { recursive: true });
const browser = await chromium.launch({ headless: true });
const results: unknown[] = [];
for (const width of [390, 1280]) {
  const context = await browser.newContext({ ...REVIEW_CONTEXT, viewport: { width, height: 900 } });
  const page = await context.newPage();
  await page.clock.setFixedTime(new Date(UI_QUALITY.demoNow));
  const active = () =>
    page.evaluate(() => {
      const el = document.activeElement as HTMLElement;
      return {
        tag: el.tagName,
        id: el.id,
        name: el.getAttribute("name"),
        role: el.getAttribute("role"),
        label: el.getAttribute("aria-label"),
        text: el.tagName === "BODY" ? "(body)" : el.textContent?.trim().slice(0, 120),
        focusVisible: el.matches(":focus-visible"),
        outline: getComputedStyle(el).outline,
      };
    });
  const route = REVIEW_ROUTES.find((r) => r.id === "sucursales-detalle")!;
  const state = route.states.find((s) => s.id === "normal") ?? route.states[0]!;
  await useReviewState(context, route, state, UI_QUALITY_BASES.web);
  const opened = await openReviewState(page, route, state, UI_QUALITY_BASES);
  await page.addStyleTag({ content: HIDE_DEV_TOOLS });
  await page.getByRole("button", { name: "Editar", exact: true }).focus();
  const beforeEdit = await active();
  await page.keyboard.press("Enter");
  await page.getByRole("form", { name: "Editar sucursal" }).waitFor();
  const afterEdit = await active();
  await page.screenshot({
    path: resolve(out, `capturas/sucursal-edicion-foco--${width}.png`),
    fullPage: true,
  });
  await page.keyboard.press("Tab");
  const tabAfterEdit = await active();
  await page.getByRole("button", { name: "Cancelar", exact: true }).focus();
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Editar", exact: true }).waitFor();
  const afterCancel = await active();
  await page.keyboard.press("Tab");
  const tabAfterCancel = await active();
  await page.screenshot({
    path: resolve(out, `capturas/sucursal-cancelar-foco--${width}.png`),
    fullPage: true,
  });
  results.push({
    screen: "sucursales-detalle",
    width,
    opened,
    beforeEdit,
    afterEdit,
    tabAfterEdit,
    afterCancel,
    tabAfterCancel,
  });

  const mr = REVIEW_ROUTES.find((r) => r.id === "machine-record")!;
  const ms = mr.states.find((s) => s.id === "normal") ?? mr.states[0]!;
  await useReviewState(context, mr, ms, UI_QUALITY_BASES.web);
  const machineOpened = await openReviewState(page, mr, ms, UI_QUALITY_BASES);
  await page.addStyleTag({ content: HIDE_DEV_TOOLS });
  await page.getByRole("button", { name: "Editar nombre y marca", exact: true }).focus();
  await page.keyboard.press("Enter");
  await page.locator(".machine-detail__form").waitFor();
  const machineAfterEdit = await active();
  await page.locator("h1").evaluate((e: HTMLElement) => {
    e.tabIndex = -1;
    e.focus();
  });
  const inputs = await page.locator(".machine-detail__form input").evaluateAll((elements) =>
    elements.map((e) => {
      const input = e as HTMLInputElement;
      const cs = getComputedStyle(e);
      const ancestors = [];
      for (
        let el: Element | null = e.parentElement;
        el && ancestors.length < 7;
        el = el.parentElement
      ) {
        const s = getComputedStyle(el);
        ancestors.push({ tag: el.tagName, className: el.className, background: s.backgroundColor });
      }
      return {
        name: input.name,
        value: input.value,
        border: cs.borderTopColor,
        borderStyle: cs.borderTopStyle,
        borderWidth: cs.borderTopWidth,
        background: cs.backgroundColor,
        color: cs.color,
        font: cs.font,
        ancestors,
      };
    }),
  );
  await page.screenshot({
    path: resolve(out, `capturas/maquina-edicion-bordes--${width}.png`),
    fullPage: true,
  });
  await page
    .locator(".machine-detail__form")
    .getByRole("button", { name: "Cancelar", exact: true })
    .focus();
  await page.keyboard.press("Enter");
  const machineAfterCancel = await active();
  results.push({
    screen: "machine-record",
    width,
    opened: machineOpened,
    machineAfterEdit,
    machineAfterCancel,
    inputs,
  });
  await context.close();
}
await writeFile(resolve(out, "mediciones/foco-y-bordes.json"), JSON.stringify(results, null, 2));
await browser.close();
console.info(JSON.stringify(results, null, 2));
