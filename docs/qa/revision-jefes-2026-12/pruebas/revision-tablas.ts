import { chromium } from "playwright";
import { writeFile } from "node:fs/promises";
import {
  REVIEW_CONTEXT,
  UI_QUALITY,
  UI_QUALITY_BASES,
  HIDE_DEV_TOOLS,
  useReviewState,
  openReviewState,
} from "../../../../tests/visual/review-page";
import { REVIEW_ROUTES, type ReviewState } from "../../../../tests/visual/ux-review.routes";

const out = "docs/qa/revision-jefes-2026-12";
const results: unknown[] = [];
const browser = await chromium.launch({ headless: true });
for (const width of [390, 768, 1280, 1440, 1920]) {
  const context = await browser.newContext({ ...REVIEW_CONTEXT, viewport: { width, height: 900 } });
  const page = await context.newPage();
  await page.addInitScript("window.__name = (fn) => fn;");
  await page.clock.setFixedTime(new Date(UI_QUALITY.demoNow));
  const open = async (id: string, sid = "normal", steps?: ReviewState["steps"]) => {
    const route = REVIEW_ROUTES.find((r) => r.id === id)!;
    const original = route.states.find((s) => s.id === sid) ?? route.states[0]!;
    const state = steps ? { ...original, steps } : original;
    await useReviewState(context, route, state, UI_QUALITY_BASES.web);
    const opened = await openReviewState(page, route, state, UI_QUALITY_BASES);
    await page.addStyleTag({ content: HIDE_DEV_TOOLS });
    if (opened.problems.length) throw new Error(JSON.stringify(opened.problems));
  };
  await open("ui-mnt-02");
  const measureMaintenance = () =>
    page.evaluate(() => {
      const region = document.querySelector(".ids-table__scroll")! as HTMLElement;
      const link = [...region.querySelectorAll("a")].find((a) =>
        a.textContent?.includes("Asignar técnico"),
      )!;
      const rr = region.getBoundingClientRect(),
        lr = link.getBoundingClientRect();
      const focus = document.activeElement as HTMLElement;
      return {
        region: {
          width: region.clientWidth,
          scrollWidth: region.scrollWidth,
          scrollLeft: region.scrollLeft,
          overflowX: getComputedStyle(region).overflowX,
          rect: rr.toJSON(),
        },
        firstAssign: {
          rect: lr.toJSON(),
          fullyWithinRegion: lr.left >= rr.left && lr.right <= rr.right,
          text: link.textContent,
        },
        active: {
          tag: focus.tagName,
          text: focus.textContent?.trim().slice(0, 80),
          focusVisible: focus.matches(":focus-visible"),
          outline: getComputedStyle(focus).outline,
        },
        pageScrollWidth: document.documentElement.scrollWidth,
      };
    });
  const initial = await measureMaintenance();
  const region = page.locator(".ids-table__scroll");
  await region.focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  const afterTab = await measureMaintenance();
  if (width === 1280)
    await page.screenshot({ path: `${out}/capturas/mantenimiento-lista-desplazada--1280.png` });
  results.push({ screen: "mantenimiento-lista", width, initial, afterTab });
  for (const view of ["lista", "bloques"]) {
    await open(
      "tickets-list",
      "normal",
      view === "bloques" ? [{ click: "Bloques", role: "radio" }] : undefined,
    );
    const data = await page.evaluate(() => {
      const main = document.querySelector("main")!,
        table = document.querySelector(".ids-table")!,
        last = document.querySelector("tbody tr:last-child")!;
      const cs = getComputedStyle(table),
        r = table.getBoundingClientRect(),
        lr = last.getBoundingClientRect();
      return {
        documentHeight: document.documentElement.scrollHeight,
        tableBottom: r.bottom + scrollY,
        afterTable: document.documentElement.scrollHeight - (r.bottom + scrollY),
        lastRowBottom: lr.bottom + scrollY,
        border: cs.borderBottom,
        borderColor: cs.borderBottomColor,
        mainPaddingBottom: getComputedStyle(main).paddingBottom,
        tableRect: r.toJSON(),
        lastRowBorder: getComputedStyle(last).borderBottom,
        bodyPadding: getComputedStyle(document.body).paddingBottom,
      };
    });
    results.push({ screen: `tickets-${view}`, width, ...data });
  }
  await open("ui-wo-01", "tablero");
  const board = await page.evaluate(() => {
    const b = document.querySelector(".work-order-board")!;
    const cols = [...document.querySelectorAll(".work-order-board__column")];
    const switcher = document.querySelector(".ids-view-switcher")!;
    return {
      columns: cols.map((e) => ({
        heading: e.querySelector("h2")?.textContent,
        rect: e.getBoundingClientRect().toJSON(),
      })),
      gridTemplateColumns: getComputedStyle(b).gridTemplateColumns,
      boardRect: b.getBoundingClientRect().toJSON(),
      closedExpanded: cols.at(-1)?.querySelector("button")?.getAttribute("aria-expanded"),
      switcherRect: switcher.getBoundingClientRect().toJSON(),
      switcherOptionsRect: switcher
        .querySelector(".ids-radio-group__options")
        ?.getBoundingClientRect()
        .toJSON(),
      radioLabels: [...switcher.querySelectorAll("label")].map((e) => ({
        rect: e.getBoundingClientRect().toJSON(),
        text: e.textContent,
      })),
    };
  });
  results.push({ screen: "ordenes-tablero", width, ...board });
  await open("maquinas");
  const machines = await page.evaluate(() => {
    const table = document.querySelector(".machines-table")!;
    return {
      containerWidth: table.getBoundingClientRect().width,
      tableClasses: table.firstElementChild?.className,
      selected: [...document.querySelectorAll(".ids-view-switcher input")]
        .filter((e) => (e as HTMLInputElement).checked)
        .map((e) => e.parentElement?.textContent),
      tableDisplay: getComputedStyle(table.querySelector("table")!).display,
    };
  });
  results.push({ screen: "maquinas", width, ...machines });
  await context.close();
  console.info("Measured", width);
}
await browser.close();
await writeFile(
  `${out}/mediciones/tablas-bordes-desplazamiento.json`,
  JSON.stringify(results, null, 2) + "\n",
);
console.info("Saved", results.length, "directed measurements.");
