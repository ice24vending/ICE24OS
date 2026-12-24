import { expect, test } from "@playwright/test";
import { UI_QUALITY, UI_QUALITY_BASES, useReviewState } from "../../visual/review-page";
import { REVIEW_ROUTES } from "../../visual/ux-review.routes";

const ticket = REVIEW_ROUTES.find((route) => route.id === "ticket-with-order")!;

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(UI_QUALITY.demoNow));
  await useReviewState(page.context(), ticket, ticket.states[0]!, UI_QUALITY_BASES.web);
});

test("UXD-42 · el menú se desplaza en el borde sin mover sus opciones y admite Tab", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 1600 });
  await page.goto(ticket.path);
  await expect(page.locator("main:visible")).toHaveAttribute("data-page-ready", "true");
  const sidebar = page.getByRole("complementary").filter({ has: page.locator("nav") });
  const nav = sidebar.getByRole("navigation", { name: "Navegación principal" });
  for (const group of await nav.getByRole("button").all()) {
    if ((await group.getAttribute("aria-expanded")) === "false") await group.press("Enter");
  }
  await page.evaluate(() => document.fonts.ready);
  const positions = () =>
    nav
      .locator('.ids-nav-item__icon, .ids-nav-item__label, [aria-current="page"]')
      .evaluateAll((items) => items.map((item) => item.getBoundingClientRect().left));
  await expect(nav.locator('[aria-current="page"]')).toHaveText("Tickets");
  expect(await nav.evaluate((el) => el.scrollHeight === el.clientHeight)).toBe(true);
  const expanded = await positions();
  await page.setViewportSize({ width: 1280, height: 720 });
  expect(await nav.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
  expect(await positions()).toEqual(expanded);
  await expect(nav).toHaveCSS("scrollbar-width", "thin");
  await expect(nav).not.toHaveCSS("scrollbar-color", "auto");

  async function checkWidth(width: number) {
    await expect(sidebar).toHaveCSS("width", `${width}px`);
    expect(await nav.evaluate((el) => el.getBoundingClientRect().right)).toBe(width);
    expect(await nav.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(1280);
  }
  await checkWidth(224);
  await sidebar.getByRole("link", { name: /ICE24/ }).focus();
  for (const item of await nav.locator("a:visible, button:visible").all()) {
    await page.keyboard.press("Tab");
    await expect(item).toBeFocused();
    await expect(item).toBeInViewport();
  }
  expect(await nav.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Contraer menú" }).click();
  await checkWidth(72);
});

for (const width of [375, 1280]) {
  test(`UXD-42 · el enlace de cabecera recupera el foco al volver de la orden a ${width} px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 812 });
    await page.goto(ticket.path);
    const order = page
      .locator("main:visible header")
      .getByRole("link", { name: "Ver orden de trabajo" });
    await expect(order).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await order.press("Enter");
    await page.getByRole("link", { name: "Volver al ticket", exact: true }).click();
    await expect(order).toBeFocused();
  });
}
