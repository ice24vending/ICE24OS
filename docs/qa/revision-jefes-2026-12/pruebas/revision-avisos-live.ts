import { chromium } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  useReviewState,
  openReviewState,
  REVIEW_CONTEXT,
  UI_QUALITY_BASES,
  UI_QUALITY,
  HIDE_DEV_TOOLS,
} from "../../../../tests/visual/review-page";
import { REVIEW_ROUTES } from "../../../../tests/visual/ux-review.routes";

const out = join(process.cwd(), "docs/qa/revision-jefes-2026-12");
await mkdir(join(out, "capturas"), { recursive: true });
await mkdir(join(out, "mediciones"), { recursive: true });
const browser = await chromium.launch({ headless: true });
const records = [];
try {
  for (const spec of [
    { route: "avisos-panel", width: 1280, height: 900, file: "avisos-seleccion--1280" },
    { route: "archivos", width: 390, height: 844, file: "archivos-detalles--390" },
  ]) {
    const context = await browser.newContext({
      ...REVIEW_CONTEXT,
      viewport: { width: spec.width, height: spec.height },
    });
    const route = REVIEW_ROUTES.find((x) => x.id === spec.route)!;
    const state = route.states.find((x) => x.id === "normal")!;
    const page = await context.newPage();
    await page.clock.setFixedTime(new Date(UI_QUALITY.demoNow));
    await useReviewState(context, route, state, UI_QUALITY_BASES.web);
    const opened = await openReviewState(page, route, state, UI_QUALITY_BASES);
    await page.addStyleTag({ content: HIDE_DEV_TOOLS });
    if (spec.route === "archivos") await page.locator(".file-details summary").first().click();
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(() => window.scrollTo(0, 0));
    const measurements = await page.evaluate(() => ({
      url: location.href,
      width: innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      mainText: document.querySelector("main")?.textContent,
      notificationCards: [...document.querySelectorAll(".alert-list .alert-card")].map((el) => ({
        title: el.querySelector(".ids-alert__title")?.textContent,
        class: el.className,
        attributes: [...el.attributes].map((a) => [a.name, a.value]),
        selectedDescendants: [
          ...el.querySelectorAll("[aria-current],[aria-selected],[data-selected]"),
        ].map((x) => x.outerHTML),
        actions: [...el.querySelectorAll(".ids-alert__actions > *")].map((x) => ({
          text: x.textContent,
          class: x.className,
        })),
      })),
      panelText: document.querySelector(".alert-panel")?.textContent,
      panelColumns: document.querySelector(".alert-workspace")
        ? getComputedStyle(document.querySelector(".alert-workspace")!).gridTemplateColumns
        : null,
      files: [...document.querySelectorAll(".file-list .ids-table__row,.file-list tr")].map(
        (x) => x.textContent,
      ),
      openFileDetails: [...document.querySelectorAll(".file-details[open]")].map(
        (x) => x.textContent,
      ),
    }));
    await page.screenshot({ path: join(out, "capturas", spec.file + ".png"), fullPage: true });
    records.push({ spec, opened, measurements });
    console.info(
      spec.file,
      JSON.stringify({
        opened,
        scrollWidth: measurements.scrollWidth,
        panels: measurements.panelColumns,
        openDetails: measurements.openFileDetails,
      }),
    );
    await context.close();
  }
  await writeFile(
    join(out, "mediciones", "avisos-archivos.json"),
    JSON.stringify({ capturedAt: "2026-12-01", demoNow: UI_QUALITY.demoNow, records }, null, 2),
  );
} finally {
  await browser.close();
}
