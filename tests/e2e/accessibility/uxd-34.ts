import { expect, type Page } from "@playwright/test";
import {
  defaultDemoState,
  DEMO_COOKIE,
  encodeDemoState,
  type DemoState,
} from "../../../apps/private-web/src/server/demo/state";
import { UI_QUALITY, UI_QUALITY_BASES } from "../../visual/review-page";

export const widths = [320, 360, 375, 640, 768, 1280, 1440, 1920];
export async function openList(
  page: Page,
  width: number,
  path: string,
  state: Partial<DemoState> = {},
) {
  await page.setViewportSize({ width, height: 900 });
  await page.clock.setFixedTime(new Date(UI_QUALITY.demoNow));
  await page.context().addCookies([
    {
      name: DEMO_COOKIE,
      value: encodeDemoState({ ...defaultDemoState(), ...state }),
      url: UI_QUALITY_BASES.web,
      httpOnly: true,
    },
  ]);
  await page.goto(path);
  await expect(page.locator("main:visible")).toHaveAttribute("data-page-ready", "true");
}
export async function checkWords(page: Page) {
  // Same Range and pseudo-label checks as uxd-mantenimiento, including nested labels.
  const errors = await page.locator("main:visible").evaluate(async (root) => {
    await document.fonts.ready;
    const errors: string[] = [];
    const range = document.createRange();
    const context = document.createElement("canvas").getContext("2d")!;
    if (document.documentElement.scrollWidth > innerWidth + 1) errors.push("página");
    for (const container of root.querySelectorAll(
      ".ids-table__scroll,td,.ids-tag,.file-row-actions .ids-button",
    )) {
      if (container.scrollWidth > container.clientWidth + 1)
        errors.push(container.textContent!.slice(0, 65));
    }
    for (const label of root.querySelectorAll(
      "th,.ids-tag,.file-row-actions .ids-button,label,.ids-table__cell--title a",
    )) {
      if (
        !label.getClientRects().length ||
        label.closest(".ids-visually-hidden") ||
        label.getBoundingClientRect().width <= 1
      )
        continue;
      const walker = document.createTreeWalker(label, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (node.parentElement?.closest(".ids-visually-hidden,svg")) continue;
        for (const word of node.textContent!.matchAll(/\S+/g)) {
          range.setStart(node, word.index);
          range.setEnd(node, word.index + word[0].length);
          if (range.getClientRects().length !== 1) errors.push(word[0]);
        }
      }
    }
    for (const selector of [
      ".alert-row-meta [data-family=priority]",
      ".alert-row-status",
      ".alert-attention",
      ".file-list .ids-tag",
      ".audit-results .ids-tag",
    ]) {
      const sizes = new Set(
        [...root.querySelectorAll(selector)].map((tag) => {
          const box = tag.getBoundingClientRect();
          return [box.width, box.height].join();
        }),
      );
      if (sizes.size > 1) errors.push(selector + " " + [...sizes].join("/"));
    }
    for (const cell of root.querySelectorAll("tbody tr:first-child td[data-label]")) {
      const width = parseFloat(getComputedStyle(cell).gridTemplateColumns);
      context.font = getComputedStyle(cell, "::before").font;
      for (const word of cell.getAttribute("data-label")!.split(" "))
        if (context.measureText(word).width > width) errors.push(word);
    }
    return errors;
  });
  expect(errors).toEqual([]);
}
export async function revealFilters(page: Page, width: number) {
  if (width < 768) await page.getByRole("button", { name: /^Filtros(?: \(\d+\))?$/u }).click();
}
