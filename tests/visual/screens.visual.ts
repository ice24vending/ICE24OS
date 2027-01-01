/**
 * Visual regression (F6-12): every screen of tests/visual/ux-review.routes.ts, in every state and
 * viewport, plus the design-system foundations and state matrices of Storybook, compared with
 * the approved baselines in tests/visual/__screenshots__. Data and dates are frozen (demo mode
 * with ICE24_DEMO_NOW and a fixed browser clock), fonts are loaded and animations disabled.
 *
 * A changed baseline is a change of screen: it needs UX approval in the PR (see
 * docs/qa/phase-6/ui-quality.md).
 */
import { join } from "node:path";

import { expect, test, type Page } from "@playwright/test";

import {
  UI_QUALITY,
  UI_QUALITY_BASES,
  allReviewRoutes,
  openReviewState,
  useReviewState,
} from "./review-page";
import { REVIEW_VIEWPORTS } from "./ux-review.routes";

async function waitForLoadingShell(page: Page, liveSummary: boolean) {
  if (await page.locator(".shell-topbar").isVisible()) {
    // PrivateShell measures the header in its hydration effect. The page data stays pending.
    await page.waitForFunction(() =>
      Boolean(document.documentElement.style.getPropertyValue("--shell-topbar-height")),
    );
    // Only a targeted request delay leaves the notification service running normally.
    const bell = page.locator(".shell-topbar .alert-bell");
    if (liveSummary && (await bell.isVisible()))
      await expect(bell).toHaveAccessibleName(/^Avisos:/);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForFunction(async () => {
      const nav = document.querySelector<HTMLElement>(".shell-sidebar__nav");
      const active = nav?.querySelector('[aria-current="page"]');
      if (!nav?.clientHeight || !active) return true;
      // Let ResizeObserver reveal the destination after the last layout change.
      const offset = nav.scrollTop;
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      );
      const frame = nav.getBoundingClientRect();
      const item = active.getBoundingClientRect();
      return (
        nav.scrollTop === offset &&
        item.height > 0 &&
        item.top >= frame.top - 1 &&
        item.bottom <= frame.bottom + 1
      );
    });
  }
  expect(await page.locator('[aria-busy="true"]').first().isVisible()).toBe(true);
}

for (const viewport of REVIEW_VIEWPORTS)
  test.describe(viewport.label, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });
    for (const route of allReviewRoutes())
      for (const state of route.states)
        test(`${route.title} · ${state.label}`, async ({ page, context }) => {
          await page.clock.setFixedTime(new Date(UI_QUALITY.demoNow));
          await useReviewState(context, route, state, UI_QUALITY_BASES.web);
          const { problems } = await openReviewState(page, route, state, UI_QUALITY_BASES);
          expect(problems, "La pantalla no llegó al estado esperado").toEqual([]);
          if (state.capture === "loading")
            await waitForLoadingShell(page, state.equipmentRequestState?.state === "loading");
          // The server can render the links before hydration reveals the current section.
          // Let the page position its own bar, preserving intentional loading captures.
          if (state.capture !== "loading" && !route.storybook)
            await expect(
              page.locator('main[data-page-ready="false"]:visible .ids-navigation-tabs:visible'),
            ).toHaveCount(0);
          // The desktop notice panel can refocus its title during the full-page capture.
          // Keep the same page origin as openReviewState, including the sticky navigation.
          if (route.id === "avisos-panel" && (await page.locator("#alert-panel").isVisible()))
            await page.evaluate(() => {
              const start = () => window.scrollTo({ top: 0, left: 0, behavior: "instant" });
              document.addEventListener("focusin", (event) => {
                if (
                  event.target instanceof Element &&
                  event.target.matches("#alert-panel .ids-panel__title")
                )
                  start();
              });
              start();
            });
          await expect(page).toHaveScreenshot(`${route.id}--${state.id}--${viewport.id}.png`, {
            fullPage: true,
            // A new support folio (random UUID) on every denied visit; its text is tested elsewhere.
            mask: [page.locator(".destination-denied__reference code")],
            stylePath: join(import.meta.dirname, "screenshot.css"),
          });
        });
  });
