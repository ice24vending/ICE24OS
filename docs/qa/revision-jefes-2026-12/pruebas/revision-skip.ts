import { chromium } from "playwright";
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
const browser = await chromium.launch({ headless: true });
for (const width of [390, 768]) {
  const context = await browser.newContext({ ...REVIEW_CONTEXT, viewport: { width, height: 900 } });
  const page = await context.newPage();
  await page.clock.setFixedTime(new Date(UI_QUALITY.demoNow));
  const route = REVIEW_ROUTES.find((r) => r.id === "ui-mnt-01")!;
  const state = route.states.find((s) => s.id === "normal") ?? route.states[0]!;
  await useReviewState(context, route, state, UI_QUALITY_BASES.web);
  await openReviewState(page, route, state, UI_QUALITY_BASES);
  await page.addStyleTag({ content: HIDE_DEV_TOOLS });
  await page.locator(".skip-link").focus();
  await page.keyboard.press("Enter");
  await page.screenshot({
    path: resolve(
      `docs/qa/revision-jefes-2026-12/capturas/mantenimiento-saltar-contenido--${width}.png`,
    ),
  });
  console.info(
    width,
    await page
      .locator("main#main-content")
      .evaluate((e) => ({ scrollMargin: getComputedStyle(e).scrollMarginTop, cls: e.className })),
  );
  await context.close();
}
await browser.close();
