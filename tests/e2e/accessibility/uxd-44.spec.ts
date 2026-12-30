import { expect, test } from "@playwright/test";
import { UI_QUALITY, UI_QUALITY_BASES, useReviewState } from "../../visual/review-page";
import { REVIEW_ROUTES } from "../../visual/ux-review.routes";
import { seriousViolations } from "./axe";

const route = REVIEW_ROUTES.find((item) => item.id === "resumen")!;
for (const persona of ["owner", "admin", "technician", "readonly"] as const) {
  for (const width of [320, 375, 768, 1280, 1440, 1920]) {
    test.describe(persona + " · " + width, () => {
      // At phone widths render the effective CSS viewport at twice the pixel density.
      test.use({ deviceScaleFactor: width < 768 ? 2 : 1 });
      test("UXD-44 " + persona + " a " + width, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await page.clock.setFixedTime(new Date(UI_QUALITY.demoNow));
        await useReviewState(
          page.context(),
          route,
          { id: persona, label: persona, demo: { persona, maintenance: "operation" } },
          UI_QUALITY_BASES.web,
        );
        const main = page.locator("main:visible");
        const ready = async () => {
          await expect(main).toHaveAttribute("data-page-ready", "true");
          await page.evaluate(() => document.fonts.ready);
        };
        const inspect = async (name: string, selector: string) => {
          await ready();
          await expect(main.getByRole("heading", { level: 1 })).toHaveCount(1);
          await expect(main.locator(".ids-operational-header")).toBeVisible();
          const content = main.locator(selector).first();
          await expect(content).toBeVisible();
          await page.evaluate(() => scrollTo(0, 0));
          if (width === 1440) {
            expect.soft((await content.boundingBox())!.y, name).toBeLessThan(450);
            if (name === "calendar")
              await expect
                .soft(main.locator("[data-calendar-day]").last())
                .toBeInViewport({ ratio: 1 });
          }
          if (
            process.env.UXD44_CAPTURES &&
            [375, 1440].includes(width) &&
            ["owner", "technician"].includes(persona)
          ) {
            await page.screenshot({
              path:
                process.env.UXD44_CAPTURES +
                "/uxd44-" +
                persona +
                "-" +
                name +
                "-" +
                width +
                ".png",
              scale: "css",
              fullPage: width === 375,
            });
          }
          expect
            .soft(
              await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
              name,
            )
            .toBe(true);
          expect.soft(await seriousViolations(page), name).toEqual([]);
          if (width >= 768) {
            await page.evaluate(() => {
              document.documentElement.style.zoom = "2";
            });
            expect
              .soft(
                await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
                name + " 200%",
              )
              .toBe(true);
            await page.evaluate(() => {
              document.documentElement.style.zoom = "";
            });
          }
        };
        await page.goto("/maintenance?view=calendar");
        await inspect("calendar", ".maintenance-calendar");
        const tabs = main.locator(".ids-navigation-tabs");
        const allDestinations = await page
          .locator(
            '.shell-sidebar :is(a[href="/maintenance"],a[href="/maintenance?view=list"],a[href="/maintenance/tickets"],a[href="/maintenance/work-orders"])',
          )
          .count();
        await expect(tabs).toBeVisible({ visible: width < 1200 || allDestinations < 4 });
        const day = main.locator("[data-calendar-day][aria-pressed=true]");
        await day.press("ArrowRight");
        await expect(day).toBeFocused();
        await page.goto("/maintenance?view=list");
        await inspect("activities", ".maintenance-activity-list");
        for (const type of ["tickets", "work-orders"]) {
          await page.goto(
            "/maintenance/" + type + "?vista=lista" + (type === "tickets" ? "" : "&view=assigned"),
          );
          await inspect(type, type === "tickets" ? ".uxd-tickets__toolbar" : ".work-order-toolbar");
          const links = main.locator(".ids-table__go-link");
          const currentTicket = links.filter({ hasText: "TKT-000001" });
          const link =
            type === "tickets" && (await currentTicket.count()) ? currentTicket : links.first();
          const id = await link.getAttribute("id");
          expect(id).toBeTruthy();
          await link.press("Enter");
          await expect(main.locator(".ids-detail-layout__body")).toBeVisible();
          await inspect(type + "-detail", ".ids-detail-layout__body");
          await main
            .getByRole("link", {
              name: type === "tickets" ? "Volver a tickets" : "Volver a órdenes",
              exact: true,
            })
            .press("Enter");
          await expect(main.locator('[id="' + id + '"]')).toBeFocused();
        }
      });
    });
  }
}

for (const width of [375, 1440]) {
  test("UXD-44 vacío y error a " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.clock.setFixedTime(new Date(UI_QUALITY.demoNow));
    await useReviewState(
      page.context(),
      route,
      { id: "empty", label: "Vacío", demo: { persona: "owner", maintenance: "operation-empty" } },
      UI_QUALITY_BASES.web,
    );
    const capture = async (name: string) => {
      await expect(page.locator("main:visible")).toHaveAttribute("data-page-ready", "true");
      await page.evaluate(() => document.fonts.ready);
      if (process.env.UXD44_CAPTURES)
        await page.screenshot({
          path: process.env.UXD44_CAPTURES + "/uxd44-" + name + "-" + width + ".png",
          fullPage: true,
        });
      expect(await seriousViolations(page)).toEqual([]);
    };
    await page.goto("/maintenance?view=list");
    await expect(
      page.getByText("Todavía no hay actividades programadas en tu contexto."),
    ).toBeVisible();
    await capture("empty");
    await page.route("**/api/tickets?*", (r) => r.fulfill({ status: 500, json: {} }));
    await page.goto("/maintenance/tickets");
    await expect(
      page.getByRole("button", { name: /Reintentar|Intentar de nuevo/ }).first(),
    ).toBeVisible();
    await expect(page.locator(".summary-urgent")).toHaveCount(0);
    await capture("error");
  });
}
