import type { Page } from "playwright";

/** Expanded desktop navigation replaces duplicate buttons from 75rem. */
export function sectionOption(page: Page, name: string) {
  const local = page
    .locator("main .ids-navigation-tabs")
    .getByRole("button", { name, exact: true });
  const link = page
    .locator(".shell:not([data-collapsed]) .shell-sidebar")
    .getByRole("link", { name, exact: true });
  return (page.viewportSize()?.width ?? 0) >= 1200 ? link : local;
}
