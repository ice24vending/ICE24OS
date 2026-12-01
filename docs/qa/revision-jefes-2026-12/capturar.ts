import { chromium } from "playwright";
import AxeBuilder from "@axe-core/playwright";
import { mkdir, writeFile } from "node:fs/promises";
import { REVIEW_ROUTES } from "../../../tests/visual/ux-review.routes";
import {
  useReviewState,
  openReviewState,
  REVIEW_CONTEXT,
  UI_QUALITY,
  HIDE_DEV_TOOLS,
} from "../../../tests/visual/review-page";

const base = "http://localhost:3200";
const out = "docs/qa/revision-jefes-2026-12";
await mkdir(`${out}/capturas`, { recursive: true });
await mkdir(`${out}/mediciones`, { recursive: true });
const configs = [
  ["resumen", "resumen"],
  ["sucursales", "sucursales"],
  ["sucursal-detalle", "sucursales-detalle"],
  ["maquinas", "maquinas"],
  ["solicitudes", "maquinas", "solicitudes"],
  ["maquina-ficha", "machine-record"],
  ["maquina-componentes", "machine-record-components"],
  ["maquina-frecuencias", "machine-record-frequencies"],
  ["maquina-calendario", "machine-record-calendar"],
  ["maquina-historial", "machine-record-history"],
  ["mantenimiento-calendario", "ui-mnt-01"],
  ["mantenimiento-lista", "ui-mnt-02"],
  ["tickets-lista", "tickets-list"],
  ["tickets-bloques", "tickets-list", "bloques"],
  ["ticket-detalle", "ui-tkt-02"],
  ["ordenes-lista", "ui-wo-01", "dueno"],
  ["ordenes-tablero", "ui-wo-01", "tablero"],
  ["orden-detalle", "work-order-detail", "dueno"],
  ["avisos", "avisos"],
  ["avisos-panel", "avisos-panel"],
  ["configuracion-datos", "configuracion-cuenta-datos"],
  ["configuracion-usuarios", "configuracion-cuenta-usuarios"],
  ["configuracion-transferencias", "configuracion-cuenta-transferencias"],
  ["configuracion-componentes", "configuracion-cuenta-componentes"],
  ["suscripcion", "suscripcion"],
  ["auditoria", "auditoria"],
  ["archivos", "archivos"],
  ["perfil", "perfil"],
];
const widths = process.env.REVIEW_WIDTHS?.split(",").map(Number) ?? [390, 768, 1280, 1440, 1920];
const filter = process.env.REVIEW_FILTER;
const browser = await chromium.launch({ headless: true });
console.info("Chromium", browser.version());
for (const width of widths) {
  const jobs = configs.filter((c) => !filter || c[0].includes(filter));
  let cursor = 0;
  await Promise.all(
    Array.from({ length: 2 }, async () => {
      while (cursor < jobs.length) {
        const [id, rid, sid] = jobs[cursor++]!;
        const route = REVIEW_ROUTES.find((r) => r.id === rid)!;
        let state = route.states.find((s) => s.id === (sid ?? "normal")) ?? route.states[0]!;
        if (id === "tickets-bloques")
          state = { ...state, steps: [{ click: "Bloques", role: "radio" }] };
        const context = await browser.newContext({
          ...REVIEW_CONTEXT,
          viewport: {
            width,
            height:
              width === 390
                ? 844
                : width === 768
                  ? 1024
                  : width === 1280
                    ? 800
                    : width === 1440
                      ? 900
                      : 1080,
          },
          serviceWorkers: "block",
        });
        const page = await context.newPage();
        await page.addInitScript("window.__name = (fn) => fn;");
        try {
          await page.clock.setFixedTime(new Date(UI_QUALITY.demoNow));
          await useReviewState(context, route, state, base);
          const ready = await openReviewState(page, route, state, { web: base, storybook: "" });
          await page.addStyleTag({ content: HIDE_DEV_TOOLS });
          const data = await page.evaluate(() => {
            const visible = (e: Element) => {
              const s = getComputedStyle(e),
                r = e.getBoundingClientRect();
              return (
                r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none"
              );
            };
            const desc = (e: Element) => ({
              tag: e.tagName,
              cls: e.getAttribute("class"),
              label: e.getAttribute("aria-label"),
              text: e.textContent?.trim().replace(/\s+/g, " ").slice(0, 140),
              rect: e.getBoundingClientRect().toJSON(),
            });
            const controls = [
              ...document.querySelectorAll(
                'main button,main a[href],main input,main select,main textarea,main summary,[role="tab"],[role="radio"]',
              ),
            ].filter(visible);
            return {
              title: document.title,
              url: location.href,
              viewport: innerWidth,
              scrollWidth: document.documentElement.scrollWidth,
              text: document.querySelector("main")?.textContent,
              overflows: [...document.querySelectorAll("main *")]
                .filter(visible)
                .filter(
                  (e) =>
                    e.getBoundingClientRect().right > innerWidth + 1 ||
                    e.getBoundingClientRect().left < -1,
                )
                .slice(0, 60)
                .map(desc),
              smallTargets: controls
                .filter((e) => {
                  const r = e.getBoundingClientRect();
                  return r.width < 24 || r.height < 24;
                })
                .map(desc),
              scrollContainers: [...document.querySelectorAll("main *")]
                .filter((e) => visible(e) && e.scrollWidth > e.clientWidth + 2)
                .map((e) => ({
                  ...desc(e),
                  sw: e.scrollWidth,
                  cw: e.clientWidth,
                  overflowX: getComputedStyle(e).overflowX,
                })),
              controls: controls.map((e) => {
                const s = getComputedStyle(e);
                return {
                  ...desc(e),
                  color: s.color,
                  background: s.backgroundColor,
                  border: s.borderColor,
                  font: s.fontSize,
                  weight: s.fontWeight,
                };
              }),
              headings: [...document.querySelectorAll("main h1,main h2,main h3")]
                .filter(visible)
                .map((e) => ({
                  ...desc(e),
                  font: getComputedStyle(e).fontSize,
                  weight: getComputedStyle(e).fontWeight,
                  color: getComputedStyle(e).color,
                })),
              selects: [...document.querySelectorAll("main select")].filter(visible).map((e) => ({
                name: e.getAttribute("name"),
                id: e.id,
                options: [...e.options].map((o) => ({ value: o.value, text: o.text })),
              })),
            };
          });
          await page.screenshot({
            path: `${out}/capturas/${id}--${width}.png`,
            fullPage: true,
            animations: "disabled",
          });
          let axe: {
            version: string;
            violations: Array<{ id: string }>;
            incomplete: unknown[];
          } | null = null;
          if ([390, 768, 1280].includes(width)) {
            const a = await new AxeBuilder({ page })
              .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
              .exclude("nextjs-portal")
              .analyze();
            axe = {
              version: a.testEngine.version,
              violations: a.violations.map((v) => ({
                id: v.id,
                impact: v.impact,
                description: v.description,
                nodes: v.nodes.map((n) => ({
                  target: n.target,
                  html: n.html,
                  summary: n.failureSummary,
                  any: n.any,
                })),
              })),
              incomplete: a.incomplete.map((v) => ({
                id: v.id,
                nodes: v.nodes.map((n) => ({ target: n.target, any: n.any })),
              })),
            };
          }
          await writeFile(
            `${out}/mediciones/${id}--${width}.json`,
            JSON.stringify({ id, width, ready, ...data, axe }, null, 2),
          );
          console.info(
            id,
            width,
            "HTTP",
            ready.status,
            "problems",
            ready.problems.length,
            "overflow",
            data.scrollWidth - width,
            "axe",
            axe?.violations.map((v) => v.id).join(",") ?? "-",
          );
        } catch (e) {
          console.info("ERROR", id, width, String(e));
          await writeFile(`${out}/mediciones/${id}--${width}-error.txt`, String(e));
        }
        await context.close();
      }
    }),
  );
}
await browser.close();
