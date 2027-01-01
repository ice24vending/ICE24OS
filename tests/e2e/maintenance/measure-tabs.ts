import { expect, type Page } from "@playwright/test";

// Focusing a filter can leave only a sliver of each tab below the sticky account bar.
// Measure the complete controls, keeping the open filters and their values in the DOM for axe.
export async function measureMaintenanceTabs(page: Page) {
  await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
  const links = page
    .getByRole("navigation", { name: "Mantenimiento", exact: true })
    .getByRole("link");
  await expect(links).toHaveCount(4);
  // The section strip scrolls independently. Verify the current link on entry, then
  // each full target in turn without moving keyboard focus away from the filters.
  const active = links.and(page.locator('[aria-current="page"]'));
  await expect(active).toBeInViewport({ ratio: 1 });
  const reveal = (el: Element) =>
    el.scrollIntoView({ inline: "nearest", block: "nearest", behavior: "instant" });
  for (const link of await links.all()) {
    await link.evaluate(reveal);
    await expect(link).toBeInViewport({ ratio: 1 });
    const box = (await link.boundingBox())!;
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
  }
  await active.evaluate(reveal);
  await expect(active).toBeInViewport({ ratio: 1 });
}
