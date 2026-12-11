/**
 * UXD-26: final sweep over every screen of the review list at the widths the visual gate does
 * not capture (360 and 1920 px) and at the effective viewport of 200% browser zoom (640 px).
 * Full-page captures cannot prove that fixed bars leave focused controls visible, so each
 * focusable control of the page is focused in the real viewport and hit-tested (WCAG 2.4.11).
 */
import { expect, test, type Page } from "@playwright/test";

import {
  UI_QUALITY,
  UI_QUALITY_BASES,
  openReviewState,
  useReviewState,
} from "../../visual/review-page";
import { REVIEW_ROUTES } from "../../visual/ux-review.routes";

const SIZES = [
  { width: 360, height: 740, label: "móvil 360", obscured: true },
  { width: 640, height: 400, label: "1280 px al 200 % (640)", obscured: true },
  { width: 1920, height: 1080, label: "escritorio 1920", obscured: false },
] as const;

const ROUTES = REVIEW_ROUTES.filter((route) => !route.storybook);

/** Focusable controls whose focused center is covered by another element (fixed bars). */
function obscuredControls(page: Page) {
  return page.evaluate(() => {
    const selector =
      'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';
    const covered: string[] = [];
    for (const element of document.querySelectorAll<HTMLElement>(`#main-content ${selector}`)) {
      if (!element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
      const before = element.getBoundingClientRect();
      if (before.width < 2 || before.height < 2) continue;
      element.focus({ preventScroll: false });
      if (document.activeElement !== element) continue;
      const box = element.getBoundingClientRect();
      // A scroll region taller than the screen cannot be fully shown; its own controls are tested.
      if (box.height > innerHeight / 2) continue;
      const x = Math.min(Math.max(box.left + box.width / 2, 0), innerWidth - 1);
      const y = Math.min(Math.max(box.top + box.height / 2, 0), innerHeight - 1);
      const hit = document.elementFromPoint(x, y);
      if (!hit || element.contains(hit) || hit.contains(element)) continue;
      // The review demo's own floating panel is never rendered in production (demo-panel.css).
      if (hit.closest(".demo-panel")) continue;
      const labels = "labels" in element ? [...((element as HTMLInputElement).labels ?? [])] : [];
      if (labels.some((label) => label.contains(hit))) continue;
      const name = (element.getAttribute("aria-label") ?? element.textContent ?? "").trim();
      const cover = hit.closest("[class]")?.className.toString().split(" ")[0] ?? hit.tagName;
      covered.push(`${element.tagName.toLowerCase()} «${name.slice(0, 40)}» bajo .${cover}`);
    }
    (document.activeElement as HTMLElement | null)?.blur();
    return covered;
  });
}

for (const size of SIZES)
  test.describe(`UXD-26 · barrido final · ${size.label}`, () => {
    test.use({ viewport: { width: size.width, height: size.height } });

    for (const route of ROUTES) {
      const state = route.states.find((candidate) => candidate.capture !== "loading");
      if (!state) continue;
      test(`${route.id} · ${state.id}: sin desplazamiento lateral${size.obscured ? " ni foco tapado" : ""}`, async ({
        page,
        context,
      }) => {
        await page.clock.setFixedTime(new Date(UI_QUALITY.demoNow));
        await useReviewState(context, route, state, UI_QUALITY_BASES.web);
        const { problems } = await openReviewState(page, route, state, UI_QUALITY_BASES);
        expect(problems, "La pantalla no llegó al estado esperado").toEqual([]);
        // Elements that end past the page edge, to name the cause instead of only a width.
        const overflowing = await page.evaluate(() => {
          const edge = document.documentElement.clientWidth;
          if (document.documentElement.scrollWidth <= edge) return [];
          return [...document.querySelectorAll<HTMLElement>("body *")]
            .filter((element) => element.getBoundingClientRect().right > edge + 1)
            .slice(0, 5)
            .map((element) => `${element.tagName.toLowerCase()}.${element.className}`);
        });
        expect(overflowing, "La página se desplaza a los lados").toEqual([]);
        if (size.obscured) expect(await obscuredControls(page)).toEqual([]);
      });
    }
  });
