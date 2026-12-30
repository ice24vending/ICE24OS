import { expect, type Page } from "@playwright/test";

// Focusing a filter can leave only a sliver of each tab below the sticky account bar.
// Measure the complete controls, keeping the open filters and their values in the DOM for axe.
export async function measureMaintenanceTabs(page: Page) {
  await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
  const links = page
    .getByRole("navigation", { name: "Mantenimiento", exact: true })
    .getByRole("link");
  await expect(links).toHaveCount(4);
  for (const link of await links.all()) {
    await expect(link).toBeInViewport({ ratio: 1 });
    const box = (await link.boundingBox())!;
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
  }
}
