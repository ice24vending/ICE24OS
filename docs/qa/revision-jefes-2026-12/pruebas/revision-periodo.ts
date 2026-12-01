import { chromium } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";
import {
  REVIEW_CONTEXT,
  UI_QUALITY,
  useReviewState,
  openReviewState,
  UI_QUALITY_BASES,
} from "../../../../tests/visual/review-page";
import { REVIEW_ROUTES } from "../../../../tests/visual/ux-review.routes";

const destination = "docs/qa/revision-jefes-2026-12";
await mkdir(`${destination}/capturas`, { recursive: true });
await mkdir(`${destination}/mediciones`, { recursive: true });
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  ...REVIEW_CONTEXT,
  viewport: { width: 1280, height: 900 },
});
const page = await context.newPage();
await page.clock.setFixedTime(new Date(UI_QUALITY.demoNow));
const base = REVIEW_ROUTES.find((route) => route.id === "ui-mnt-02")!;
const normal = base.states.find((state) => state.id === "normal")!;
await useReviewState(context, base, normal, UI_QUALITY_BASES.web);
const observations: unknown[] = [];
for (const [label, path] of [
  ["vencidas-sin-periodo", "/maintenance?view=list&state=overdue"],
  ["vencidas-proximos-7-dias", "/maintenance?view=list&state=overdue&period=next7days"],
] as const) {
  const result = await openReviewState(page, { ...base, path }, normal, UI_QUALITY_BASES);
  observations.push({
    label,
    url: page.url(),
    problems: result.problems,
    mainText: await page.locator("main").innerText(),
    rows: await page.locator("main tbody tr").count(),
    period: await page.getByLabel("Periodo", { exact: true }).inputValue(),
    state: await page.getByLabel("Estado", { exact: true }).inputValue(),
  });
  if (label === "vencidas-proximos-7-dias")
    await page.screenshot({
      path: `${destination}/capturas/mantenimiento-periodo--1280.png`,
      fullPage: true,
    });
}
await page.setViewportSize({ width: 390, height: 844 });
const mobile = await openReviewState(
  page,
  { ...base, path: "/maintenance?view=list&state=overdue" },
  normal,
  UI_QUALITY_BASES,
);
const toggle = page.locator(".ids-list-layout__filters-toggle");
const fields = page.locator(".ids-list-layout__filter-fields");
observations.push({
  label: "filtro-activo-movil",
  url: page.url(),
  problems: mobile.problems,
  toggleText: await toggle.innerText(),
  expanded: await toggle.getAttribute("aria-expanded"),
  hiddenFields: !(await fields.isVisible()),
  selectedState: await page.getByLabel("Estado", { exact: true }).inputValue(),
  rows: await page.locator("main tbody tr").count(),
});
await page.screenshot({
  path: `${destination}/capturas/mantenimiento-filtro-activo--390.png`,
  fullPage: true,
});
await writeFile(
  `${destination}/mediciones/mantenimiento-periodo.json`,
  JSON.stringify(
    { checkedAt: "2026-12-01", sourceCommit: "f536e97", demoNow: UI_QUALITY.demoNow, observations },
    null,
    2,
  ) + "\n",
);
console.info(JSON.stringify(observations, null, 2));
await browser.close();
