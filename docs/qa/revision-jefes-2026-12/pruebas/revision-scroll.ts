import { chromium } from "playwright";
import { copyFile, writeFile } from "node:fs/promises";
import {
  REVIEW_CONTEXT,
  UI_QUALITY,
  UI_QUALITY_BASES,
  HIDE_DEV_TOOLS,
  useReviewState,
  openReviewState,
} from "../../../../tests/visual/review-page";
import { REVIEW_ROUTES } from "../../../../tests/visual/ux-review.routes";
const out = "docs/qa/revision-jefes-2026-12";
await copyFile(
  `${out}/capturas/mantenimiento-lista-desplazada--1280.png`,
  `${out}/capturas/mantenimiento-lista-foco-recortado--1280.png`,
);
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  ...REVIEW_CONTEXT,
  viewport: { width: 1280, height: 900 },
});
const page = await context.newPage();
await page.addInitScript("window.__name = (fn) => fn;");
await page.clock.setFixedTime(new Date(UI_QUALITY.demoNow));
const route = REVIEW_ROUTES.find((r) => r.id === "ui-mnt-02")!,
  state = route.states.find((s) => s.id === "normal")!;
await useReviewState(context, route, state, UI_QUALITY_BASES.web);
await openReviewState(page, route, state, UI_QUALITY_BASES);
await page.addStyleTag({ content: HIDE_DEV_TOOLS });
const region = page.locator(".ids-table__scroll");
await region.focus();
const before = await region.evaluate((e) => ({
  left: e.scrollLeft,
  clientWidth: e.clientWidth,
  scrollWidth: e.scrollWidth,
  role: e.getAttribute("role"),
  tabindex: e.getAttribute("tabindex"),
}));
for (let i = 0; i < 10; i++) await page.keyboard.press("ArrowRight");
await page.waitForTimeout(400);
const after = await region.evaluate((e) => ({
  left: e.scrollLeft,
  clientWidth: e.clientWidth,
  scrollWidth: e.scrollWidth,
  focused: document.activeElement === e,
}));
await page.keyboard.press("Tab");
await page.keyboard.press("Tab");
const afterTab = await page.evaluate(() => {
  const region = document.querySelector(".ids-table__scroll")!;
  const link = document.activeElement!;
  const r = region.getBoundingClientRect(),
    lr = link.getBoundingClientRect();
  return {
    text: link.textContent,
    link: lr.toJSON(),
    region: r.toJSON(),
    fullyWithin: lr.left >= r.left && lr.right <= r.right,
    scrollLeft: region.scrollLeft,
  };
});
await page.screenshot({ path: `${out}/capturas/mantenimiento-lista-desplazada--1280.png` });
await writeFile(
  `${out}/mediciones/mantenimiento-scroll-teclado.json`,
  JSON.stringify(
    {
      width: 1280,
      before,
      action: "Foco región, 10 ArrowRight, Tab máquina, Tab Asignar",
      after,
      afterTab,
    },
    null,
    2,
  ) + "\n",
);
console.info(JSON.stringify({ before, after, afterTab }, null, 2));
await browser.close();
