import { chromium } from "playwright";
import { writeFile } from "node:fs/promises";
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
const browser = await chromium.launch({ headless: true });
const results: unknown[] = [];
for (const width of [390, 768]) {
  const context = await browser.newContext({ ...REVIEW_CONTEXT, viewport: { width, height: 900 } });
  const page = await context.newPage();
  await page.clock.setFixedTime(new Date(UI_QUALITY.demoNow));
  const open = async (id: string) => {
    const route = REVIEW_ROUTES.find((r) => r.id === id)!;
    const state = route.states.find((s) => s.id === "normal") ?? route.states[0]!;
    await useReviewState(context, route, state, UI_QUALITY_BASES.web);
    const ready = await openReviewState(page, route, state, UI_QUALITY_BASES);
    await page.addStyleTag({ content: HIDE_DEV_TOOLS });
    return ready;
  };
  for (const id of ["ui-mnt-01", "machine-record-calendar"]) {
    const ready = await open(id);
    await page.locator(".skip-link").focus();
    const skip = await page.locator(".skip-link").evaluate((e) => ({
      text: e.textContent,
      href: e.getAttribute("href"),
      rect: e.getBoundingClientRect().toJSON(),
      visibility: getComputedStyle(e).visibility,
      outline: getComputedStyle(e).outline,
    }));
    await page.keyboard.press("Enter");
    const skipResult = await page.evaluate(() => ({
      tag: document.activeElement?.tagName,
      id: document.activeElement?.id,
      main: document.querySelector("main#main-content")?.getBoundingClientRect().toJSON(),
      h1: document.querySelector("main h1")?.getBoundingClientRect().toJSON(),
      header: document.querySelector("header")?.getBoundingClientRect().toJSON(),
    }));
    await page.keyboard.press("Tab");
    const tabAfterSkip = await page.evaluate(() => ({
      tag: document.activeElement?.tagName,
      text: document.activeElement?.textContent,
      inMain: !!document.activeElement?.closest("main"),
      rect: document.activeElement?.getBoundingClientRect().toJSON(),
    }));
    await page.locator('[data-calendar-day="2026-10-20"]').focus();
    const keys = [];
    for (const key of [
      "ArrowRight",
      "ArrowDown",
      "ArrowLeft",
      "ArrowUp",
      "Home",
      "End",
      "PageDown",
      "PageUp",
    ]) {
      await page.keyboard.press(key);
      await page.waitForTimeout(60);
      keys.push(
        await page.evaluate((key) => {
          const e = document.activeElement!;
          return {
            key,
            tag: e.tagName,
            day: e.getAttribute("data-calendar-day"),
            label: e.getAttribute("aria-label"),
            focusVisible: e.matches(":focus-visible"),
            outline: getComputedStyle(e).outline,
            rect: e.getBoundingClientRect().toJSON(),
            selectedCount: document.querySelectorAll(
              '.maintenance-calendar__select-day[aria-pressed="true"]',
            ).length,
            tabStops: document.querySelectorAll('.maintenance-calendar__select-day[tabindex="0"]')
              .length,
            announcement: document.querySelector('[aria-label="Cambio de calendario"]')
              ?.textContent,
          };
        }, key),
      );
    }
    const iconButtons = await page.locator("button").evaluateAll((elements) =>
      elements
        .filter((e) => !e.textContent?.trim())
        .map((e) => ({
          label: e.getAttribute("aria-label"),
          title: e.getAttribute("title"),
          outer: e.outerHTML.slice(0, 180),
        })),
    );
    results.push({ id, width, ready, skip, skipResult, tabAfterSkip, keys, iconButtons });
    await page.locator(".maintenance-calendar").screenshot({
      path: resolve(
        out,
        `capturas/${id === "ui-mnt-01" ? "mantenimiento" : "maquina"}-calendario-teclado--${width}.png`,
      ),
    });
  }
  await open("sucursales");
  const choices = await page.locator(".ids-view-switcher input").evaluateAll((elements) =>
    elements.map((e) => {
      const input = e as HTMLInputElement;
      const label = input.labels?.[0];
      return {
        input: input.getBoundingClientRect().toJSON(),
        labelText: label?.textContent,
        label: label?.getBoundingClientRect().toJSON(),
      };
    }),
  );
  results.push({ id: "sucursales-view-targets", width, choices });
  const ready = await open("machine-record-frequencies");
  const frequencies = await page
    .locator(".ids-tabs__panel .ids-table")
    .first()
    .evaluate((table) => {
      const row = table.querySelector("tbody tr")!;
      const cells = [...row.querySelectorAll("td")].map((e) => {
        const s = getComputedStyle(e);
        return {
          label: e.getAttribute("data-label"),
          width: e.getBoundingClientRect().width,
          height: e.getBoundingClientRect().height,
          paddingInlineStart: s.paddingInlineStart,
          paddingInlineEnd: s.paddingInlineEnd,
          overflowWrap: s.overflowWrap,
          wordBreak: s.wordBreak,
          whiteSpace: s.whiteSpace,
          text: e.textContent?.trim().slice(0, 140),
        };
      });
      const warning = table.querySelector(".config-warning")!;
      const s = getComputedStyle(warning);
      return {
        tableWidth: table.getBoundingClientRect().width,
        tableLayout: getComputedStyle(table.querySelector("table")!).tableLayout,
        cells,
        warning: {
          width: warning.getBoundingClientRect().width,
          height: warning.getBoundingClientRect().height,
          paddingLeft: s.paddingLeft,
          paddingRight: s.paddingRight,
          borderLeft: s.borderLeftWidth,
          fontSize: s.fontSize,
          lineHeight: s.lineHeight,
          overflowWrap: s.overflowWrap,
          wordBreak: s.wordBreak,
          text: warning.textContent,
        },
      };
    });
  const firstRow = page.locator(".ids-tabs__panel .ids-table").first().locator("tbody tr").first();
  await firstRow.screenshot({
    path: resolve(out, `capturas/maquina-frecuencias-fila--${width}.png`),
  });
  results.push({ id: "maquina-frecuencias-fila", width, ready, ...frequencies });
  await context.close();
}
await writeFile(
  resolve(out, "mediciones/teclado-y-frecuencias.json"),
  JSON.stringify(results, null, 2),
);
await browser.close();
console.info(JSON.stringify(results));
