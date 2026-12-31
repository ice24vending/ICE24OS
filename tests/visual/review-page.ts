/**
 * Opens one screen of tests/visual/ux-review.routes.ts in one state, the same way for the UX
 * gallery (`pnpm ux:snapshots`, F6-00), the accessibility gate and the visual regression
 * (`pnpm test:ui`, F6-12): demo cookie, navigation, waiting for data and the state's steps.
 */
import { sectionOption } from "./section-option";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import type { BrowserContext, Page } from "playwright";

import {
  DEMO_COOKIE,
  defaultDemoState,
  encodeDemoState,
} from "../../apps/private-web/src/server/demo/state";
import {
  REVIEW_ROUTES,
  matrixRoutes,
  type ReviewRoute,
  type ReviewState,
  type StoryEntry,
} from "./ux-review.routes";

/** Servers of `pnpm test:ui` (F6-12): private web in demo mode and the static Storybook. */
export const UI_QUALITY = {
  webPort: Number(process.env.UI_QUALITY_WEB_PORT ?? 3200),
  storybookPort: Number(process.env.UI_QUALITY_STORYBOOK_PORT ?? 6106),
  /** Frozen clock of the demo data (server) and of the browser: same dates on every run. */
  demoNow: "2026-10-20T16:00:00.000Z",
} as const;

export const UI_QUALITY_BASES = {
  // `localhost`: `next dev` reports this host, and the BFF's CSRF check compares origins.
  web: `http://localhost:${UI_QUALITY.webPort}`,
  storybook: `http://127.0.0.1:${UI_QUALITY.storybookPort}`,
} as const;

const STORYBOOK_INDEX = join(import.meta.dirname, "../../storybook-static/index.json");

/** Stories of the static Storybook (`pnpm storybook:build` writes its index). */
export function storybookStories(index = STORYBOOK_INDEX): StoryEntry[] {
  const parsed = JSON.parse(readFileSync(index, "utf8")) as {
    entries: Record<string, StoryEntry>;
  };
  return Object.values(parsed.entries).filter((entry) => entry.type === "story");
}

/** The whole review list: screens, foundations and one route per state matrix. */
export const allReviewRoutes = (): ReviewRoute[] => [
  ...REVIEW_ROUTES,
  ...matrixRoutes(storybookStories()),
];

/** Hides the Next.js development indicator, which is not part of the product. */
export const HIDE_DEV_TOOLS = "nextjs-portal { display: none !important; }";

/** Same locale and time zone as the target users (and for every machine that captures). */
export const REVIEW_CONTEXT = {
  locale: "es-MX",
  timezoneId: "America/Mexico_City",
  reducedMotion: "reduce",
} as const;

export interface ReviewBases {
  /** Private web in demo mode. */
  readonly web: string;
  /** Static Storybook (storybook-static/), for routes with `storybook`. */
  readonly storybook: string;
}

/** Demo selection of the state as the session cookie; public routes go without it. */
export async function useReviewState(
  context: BrowserContext,
  route: ReviewRoute,
  state: ReviewState,
  web: string,
) {
  await context.clearCookies();
  if (state.equipmentRequestState) {
    const requestState = state.equipmentRequestState;
    await context.route("**/api/equipment?*", async (route) => {
      if (new URL(route.request().url()).searchParams.get("path") !== requestState.path)
        return route.continue();
      if (requestState.state === "offline") return route.abort("internetdisconnected");
      if (requestState.state === "error")
        return route.fulfill({
          status: 503,
          json: {
            message: "No fue posible cargar la información.",
            code: "DEPENDENCY_UNAVAILABLE",
            correlationId: "c0ffee00-0000-4000-8000-0000000003e7",
          },
        });
      // Leave this one request pending until the context closes after the loading capture.
      await new Promise<void>((resolve) => context.once("close", () => resolve()));
    });
  }
  if (route.anonymous) return;
  await context.addCookies([
    {
      name: DEMO_COOKIE,
      value: encodeDemoState({ ...defaultDemoState(), ...state.demo }),
      url: web,
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
}

/** Loads the screen and leaves it ready to inspect; `problems` lists what did not go as expected. */
async function alignEquipmentTab(page: Page, route: ReviewRoute) {
  if (!route.id.startsWith("machine-record-")) return;
  // Click auto-scrolling can stop at different offsets depending on hydration/font timing.
  // Keep the selected tab visible at a reproducible offset, without changing product styles.
  await page.getByRole("tablist", { name: "Secciones de la máquina" }).evaluate((list) => {
    list.querySelector('[aria-selected="true"]')?.scrollIntoView({
      behavior: "instant",
      block: "nearest",
      inline: "start",
    });
  });
}

async function takeOverReturnScroll(page: Page) {
  const waitForFrames = () =>
    page.evaluate(
      () =>
        new Promise<void>((resolve) => {
          requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
        }),
    );
  // Return focus queues two positioning frames and keeps anchoring the row on resize.
  // Let those frames finish, then use the same real wheel takeover as a person scrolling.
  await waitForFrames();
  // Upward movement also stays at zero if the compositor applies it after normalization.
  await page.mouse.wheel(0, -1);
  // wheel() does not wait for scrolling; finish its paint before normalizing the capture.
  await waitForFrames();
}

const sectionNames = new Set([
  "Usuarios",
  "Transferencias",
  "Componentes y frecuencias",
  "Solicitudes",
]);

export async function openReviewState(
  page: Page,
  route: ReviewRoute,
  state: ReviewState,
  bases: ReviewBases,
) {
  const problems: string[] = [];
  const onError = (error: Error) => problems.push(`Error en la página: ${error.message}`);
  page.on("pageerror", onError);
  try {
    const url = route.storybook
      ? `${bases.storybook}/iframe.html?id=${encodeURIComponent(route.storybook)}&viewMode=story`
      : `${bases.web}${route.path}`;
    if (state.capture === "loading") {
      const response = await page.goto(url, { waitUntil: state.steps?.length ? "load" : "commit" });
      // Some forms load after a selection, rather than during server rendering.
      if (state.steps?.some((step) => "fill" in step && step.role))
        await page.locator('main:visible[data-page-ready="true"]').waitFor();
      for (const step of state.steps ?? []) {
        if ("expand" in step)
          await page.locator("summary").filter({ hasText: step.expand }).first().click();
        else if ("select" in step)
          await page.getByLabel(step.select, { exact: true }).selectOption(step.value);
        else if ("fill" in step)
          await (
            step.role
              ? page.getByRole(step.role, { name: step.fill, exact: true })
              : page.getByLabel(step.fill)
          ).fill(step.value);
        else if (!step.role && sectionNames.has(step.click))
          await sectionOption(page, step.click).click();
        else await page.getByRole(step.role ?? "button", { name: step.click, exact: true }).click();
      }
      await page
        .waitForSelector('[aria-busy="true"]', { timeout: 8_000 })
        .catch(() => problems.push("No apareció el estado de carga."));
      // Streaming exposes the skeleton before its CSS finishes loading. Measure styled
      // targets, while keeping the loading state instead of waiting for the whole response.
      await page.waitForFunction(() =>
        [...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')].every(
          (link) => link.sheet !== null,
        ),
      );
      await page.evaluate(() => document.fonts.ready);
      if (
        (route.id === "maquinas" || route.id === "sucursales") &&
        (page.viewportSize()?.width ?? 0) < 768
      ) {
        // The mobile filter button hydrates while the list remains a skeleton.
        await page.waitForFunction(
          () =>
            document.querySelector<HTMLButtonElement>(".ids-list-layout__filters-toggle")
              ?.disabled === false,
        );
        // Machines holds only its data request; let the live shell counter settle too.
        if (state.equipmentRequestState)
          await page.locator('.alert-bell[aria-label^="Avisos:"]').waitFor();
      }
      if (
        (route.id === "administracion-ice24" || route.id === "ice24-cuenta-detalle") &&
        (page.viewportSize()?.width ?? 0) >= 1024
      ) {
        // The demo strip shortens the sidebar. During streaming the shell reveals its last
        // destination on hydration. Verify it is fully in view while the data is still loading.
        await page.waitForFunction(() => {
          const nav = document.querySelector(".shell-sidebar__nav");
          const active = nav?.querySelector('[aria-current="page"]')?.getBoundingClientRect();
          if (!nav || !active) return false;
          const frame = nav.getBoundingClientRect();
          return active.height > 0 && active.top >= frame.top && active.bottom <= frame.bottom;
        });
      }
      await alignEquipmentTab(page, route);
      // Match loaded captures: clicking a tab scrolls the surrounding list beneath the
      // fixed header. Start the full-page capture and axe measurement at the top.
      if (state.steps?.length)
        await page.evaluate(() => {
          (document.activeElement as HTMLElement | null)?.blur();
          window.scrollTo({ top: 0, left: 0, behavior: "instant" });
        });
      if (!(await page.locator('[aria-busy="true"]').first().isVisible()))
        problems.push("El estado de carga terminó antes de la captura.");
      return { status: response?.status() ?? null, problems };
    }
    if (state.focusAfterSteps) await page.emulateMedia({ reducedMotion: "reduce" });
    const response = await page.goto(url, { waitUntil: "load" });
    if (state.queuedWorkOrder) {
      // Block health before opening the downloaded order: an already-authorized sync can
      // otherwise reach the first queued photo after the flow disconnects the browser.
      // Preserve the real pending photos/closure without simulating a successful upload.
      await page
        .context()
        .route("**/api/synchronization/health", (route) =>
          route.fulfill({ status: 503, json: { message: "Servicio temporalmente no disponible" } }),
        );
      const { offlineFieldFlow } = await import("../e2e/maintenance/offline-field-flow");
      await offlineFieldFlow(page, bases.web, undefined, { stopAfterQueue: true });
      await page.context().setOffline(Boolean(state.offlineAfterQueue));
      await page.goto(url, { waitUntil: "load" });
      await page.getByRole("heading", { name: "Imagen pendiente" }).first().waitFor();
    }
    if (route.storybook) {
      await page
        .waitForFunction(
          () => (document.querySelector("#storybook-root")?.childElementCount ?? 0) > 0,
          undefined,
          { timeout: 15_000 },
        )
        .catch(() => problems.push("La historia de Storybook no se mostró."));
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(300);
      return { status: response?.status() ?? null, problems };
    }
    // Background notification polling may never become idle. This is only a best-effort
    // settling pause; the busy-state assertion below remains the readiness gate.
    await page.waitForLoadState("networkidle", { timeout: 1_500 }).catch(() => undefined);
    // Client screens (equipment) fetch after hydration; let them settle.
    await page
      .waitForFunction(() => !document.querySelector('[aria-busy="true"]'), undefined, {
        timeout: 10_000,
      })
      .catch(() => problems.push("La pantalla siguió cargando."));
    // ListLayout enables its filter toggle after hydration. Measuring during that transition
    // mixes disabled colors with enabled semantics and produces a transient axe violation.
    await page
      .waitForFunction(
        () => !document.querySelector(".ids-list-layout__filters-toggle:disabled"),
        undefined,
        { timeout: 10_000 },
      )
      .catch(() => problems.push("Los filtros no terminaron de habilitarse."));
    if (state.openDemoPanel) await page.click(".demo-panel summary");
    if (state.openContextSelector) await page.click(".context-trigger");
    const before = new URL(page.url()).pathname;
    try {
      // Both panels rely on client handlers. Before hydration the help button is
      // inert and a notice link follows its standalone detail even on desktop.
      if (
        route.id === "ayuda-navegacion" ||
        route.id === "avisos-panel" ||
        state.steps?.some((step) => "fill" in step && step.role)
      )
        await page.locator('main:visible[data-page-ready="true"]').waitFor();
      for (const step of state.steps ?? []) {
        if ("expand" in step)
          await page.locator("summary").filter({ hasText: step.expand }).first().click();
        else if ("click" in step && !step.role && sectionNames.has(step.click))
          await sectionOption(page, step.click).click({ timeout: 10000 });
        else if ("click" in step)
          await page
            .getByRole(step.role ?? "button", { name: step.click })
            .first()
            .click({ timeout: 10_000 });
        else if ("fill" in step)
          await (
            step.role
              ? page.getByRole(step.role, { name: step.fill, exact: true })
              : page.getByLabel(step.fill).first()
          ).fill(step.value, { timeout: 10_000 });
        else
          // By role: the context trigger's aria-label also says "Sucursal"/"Máquina", and the
          // label text of required fields carries a hidden "*" that breaks exact getByLabel.
          await page
            .getByRole("combobox", { name: step.select, exact: true })
            .first()
            .selectOption(step.value, { timeout: 10_000 });
      }
    } catch (cause) {
      problems.push(`No se pudo completar un paso: ${(cause as Error).message.split("\n")[0]}`);
    }
    if (state.readyAfterSteps)
      await page.locator(state.readyAfterSteps).first().waitFor({ state: "visible" });
    // Only when a step navigated (e.g. «Ver detalle» below 1280 px): wait for the destination's
    // single main to be ready (UXD-00 contract). In-page steps keep their own checks below.
    if (state.steps?.length && new URL(page.url()).pathname !== before)
      await page
        .waitForFunction(
          () => {
            // Pages outside the contract (no data-page-ready) pass; a streamed loading main
            // still beside the real one, or one not ready yet, keeps waiting.
            const mains = document.querySelectorAll("main#main-content");
            return (
              mains.length <= 1 &&
              !document.querySelector('main#main-content[data-page-ready="false"]')
            );
          },
          undefined,
          { timeout: 10_000 },
        )
        .catch(() => problems.push("La pantalla de destino no quedó lista."));
    if (state.steps?.length)
      await page
        .waitForFunction(
          () => !document.querySelector('[aria-busy="true"], .ids-button--loading'),
          undefined,
          {
            timeout: 10_000,
          },
        )
        .catch(() => problems.push("La acción siguió enviándose."));
    await page.evaluate(() => document.fonts.ready);
    await alignEquipmentTab(page, route);
    // Full-page captures start at the top; the clicks may have scrolled and focused a control.
    if (state.focusAfterSteps)
      await page.waitForFunction(
        (selector) => document.activeElement?.matches(selector),
        state.focusAfterSteps,
      );
    if (route.id === "base-comun-retorno") await takeOverReturnScroll(page);
    if (state.steps?.length || state.focusAfterSteps)
      await page.evaluate(() => {
        (document.activeElement as HTMLElement | null)?.blur();
        window.scrollTo({ top: 0, left: 0, behavior: "instant" });
      });
    if (route.id === "base-comun-retorno")
      await page.waitForFunction(() => window.scrollX === 0 && window.scrollY === 0);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(300);
    const status = response?.status() ?? null;
    if (status !== null && status >= 500) problems.push(`Respuesta HTTP ${status}.`);
    return { status, problems };
  } finally {
    page.off("pageerror", onError);
  }
}
