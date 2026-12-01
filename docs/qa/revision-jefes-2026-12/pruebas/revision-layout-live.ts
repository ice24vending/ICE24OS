import { chromium } from "playwright";
import { writeFile } from "node:fs/promises";
import {
  useReviewState,
  openReviewState,
  REVIEW_CONTEXT,
  UI_QUALITY_BASES,
  UI_QUALITY,
} from "../../../../tests/visual/review-page";
import { REVIEW_ROUTES } from "../../../../tests/visual/ux-review.routes";
const browser = await chromium.launch({ headless: true });
const records = [];
try {
  for (const [rid, widths] of [
    ["perfil", [390, 768, 1280, 1440, 1920]],
    ["configuracion-cuenta-componentes", [390, 768, 1280]],
  ] as const) {
    for (const width of widths) {
      const context = await browser.newContext({
        ...REVIEW_CONTEXT,
        viewport: { width, height: width < 1000 ? 844 : 900 },
      });
      const route = REVIEW_ROUTES.find((x) => x.id === rid)!;
      const state = route.states.find((x) => x.id === "normal")!;
      const page = await context.newPage();
      await page.addInitScript("window.__name = (fn) => fn;");
      await page.clock.setFixedTime(new Date(UI_QUALITY.demoNow));
      await useReviewState(context, route, state, UI_QUALITY_BASES.web);
      const ready = await openReviewState(page, route, state, UI_QUALITY_BASES);
      const measures = await page.evaluate(() => {
        const measure = (el: Element | null) =>
          !el
            ? null
            : {
                tag: el.tagName,
                text: el.textContent?.trim().slice(0, 150),
                rect: el.getBoundingClientRect().toJSON(),
                font: getComputedStyle(el).fontSize,
                weight: getComputedStyle(el).fontWeight,
                color: getComputedStyle(el).color,
                maxWidth: getComputedStyle(el).maxWidth,
                columns: getComputedStyle(el).gridTemplateColumns,
                visible: el.checkVisibility(),
                closedDetails: !!el.closest("details:not([open])"),
              };
        return {
          main: measure(document.querySelector("main")),
          layout: measure(document.querySelector(".ids-detail-layout")),
          overview: measure(document.querySelector(".profile-overview")),
          model: measure(document.querySelector(".config-account select")),
          headings: [...document.querySelectorAll(".config-account h3,.config-account h4")].map(
            measure,
          ),
          facts: [
            ...document.querySelectorAll(
              ".config-account .config-facts dt,.config-account .config-facts dd",
            ),
          ].map(measure),
          checkboxes: [...document.querySelectorAll("main input[type=checkbox]")].map((el) => ({
            input: measure(el),
            label: measure(el.closest("label")),
            html: el.outerHTML,
            details: el.closest("details")?.outerHTML.slice(0, 400),
          })),
        };
      });
      records.push({ rid, width, ready, measures });
      console.info(
        rid,
        width,
        JSON.stringify({
          layout: measures.layout?.rect,
          overview: measures.overview?.columns,
          model: measures.model?.font,
          checkboxes: measures.checkboxes,
        }),
      );
      await context.close();
    }
  }
  await writeFile(
    "docs/qa/revision-jefes-2026-12/mediciones/perfil-componentes-layout.json",
    JSON.stringify(records, null, 2),
  );
} finally {
  await browser.close();
}
