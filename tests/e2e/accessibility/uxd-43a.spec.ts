import { expect, test } from "@playwright/test";
import { UI_QUALITY, UI_QUALITY_BASES, useReviewState } from "../../visual/review-page";
import { REVIEW_ROUTES } from "../../visual/ux-review.routes";
import { seriousViolations } from "./axe";
const route = REVIEW_ROUTES.find((item) => item.id === "resumen")!;
for (const persona of ["owner", "admin", "technician", "readonly", "platform"] as const) {
  for (const width of [320, 375, 768, 1024, 1280, 1440, 1536, 1920]) {
    test("UXD-43A " + persona + " a " + width, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.clock.setFixedTime(new Date(UI_QUALITY.demoNow));
      await useReviewState(
        page.context(),
        route,
        { id: persona, label: persona, demo: { persona, maintenance: "operation" } },
        UI_QUALITY_BASES.web,
      );
      await page.goto("/summary");
      await expect(page.locator("main:visible")).toHaveAttribute("data-page-ready", "true");
      await page.evaluate(() => document.fonts.ready);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^Hola, /);
      await expect(page.locator(".summary-row")).toHaveCount(3);
      if (persona === "readonly" || persona === "technician")
        await expect(page.getByRole("link", { name: "Nueva lectura sanitaria" })).toHaveCount(0);
      if (persona === "readonly")
        await expect(page.getByRole("link", { name: "Reportar una falla" })).toHaveCount(0);
      if (width === 1440)
        for (const selector of [".summary-hero", ".summary-kpis", "#summary-next", ".summary-row"])
          await expect(page.locator(selector).first()).toBeInViewport({ ratio: 1 });
      if (width < 768) {
        const kpis = page.locator(".summary-kpis");
        expect((await kpis.locator(".ids-kpi").last().boundingBox())!.width).toBeCloseTo(
          (await kpis.boundingBox())!.width,
          0,
        );
      }

      const check = async () => {
        if (width >= 1024)
          await expect
            .poll(() =>
              page.evaluate(() =>
                Math.abs(
                  document.querySelector(".shell-sidebar__brand")!.getBoundingClientRect().bottom -
                    document.querySelector(".shell-topbar")!.getBoundingClientRect().bottom,
                ),
              ),
            )
            .toBeLessThanOrEqual(1);

        expect(
          await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        ).toBe(true);
        expect(await seriousViolations(page)).toEqual([]);
      };

      if (persona === "owner") {
        await expect(page.locator(".summary-hero .summary-heading svg")).toHaveCount(0);
        for (const link of await page.locator(".summary-attend,.summary-link:visible").all()) {
          expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
        }
        await expect(page.locator(".alert-badge")).toHaveCount(1);
        const badgeColors = await page
          .locator(".alert-badge,.shell-sidebar .ids-badge")
          .evaluateAll((badges) => badges.map((b) => getComputedStyle(b).backgroundColor));
        expect(badgeColors).toHaveLength(2);
        expect(badgeColors[0]).toBe(badgeColors[1]);
      }
      await check();
      const nav = page.getByRole("navigation", { name: "Navegación principal" });
      const trigger = page.getByRole("button", {
        name: width < 1024 ? "Abrir menú" : "Contraer menú",
      });

      if (persona === "owner" && width >= 1024) {
        await page
          .locator(".shell-topbar .context-trigger strong")
          .first()
          .evaluate((el) => {
            el.textContent = "Hielo Polar del Norte · Sucursal de distribución y mantenimiento";
          });
        await page.addStyleTag({ content: "html{zoom:2}" });
        await check();
        await trigger.press("Enter");
        await check();
        await page.getByRole("button", { name: "Expandir menú" }).press("Enter");
        await page.addStyleTag({ content: "html{zoom:1}" });
      }
      await page.setViewportSize({ width, height: 420 });
      await trigger.press("Enter");
      await expect(nav.locator('[aria-current="page"]')).toBeInViewport();
      await expect(nav.getByRole("list", { name: "General" }).getByRole("link")).toHaveCount(2);
      // On short screens the header scrolls away. Compare both bars at the page origin.
      if (width >= 1024) await page.evaluate(() => window.scrollTo(0, 0));
      await check();
      if (width < 1024) {
        await page.keyboard.press("Escape");
        await expect(trigger).toBeFocused();
      } else {
        const expand = page.getByRole("button", { name: "Expandir menú" });
        await expect(expand).toBeFocused();
        await page.reload();
        await expect(expand).toHaveAttribute("aria-expanded", "false");
        await expand.press("Enter");
        await expect(trigger).toBeFocused();
      }
    });
  }
}

test("UXD-43A · cambiar a modo lectura conserva accesos de consulta", async ({ page }) => {
  await useReviewState(
    page.context(),
    route,
    {
      id: "read",
      label: "Lectura",
      demo: { persona: "owner", mode: "READ_ONLY", maintenance: "operation" },
    },
    UI_QUALITY_BASES.web,
  );
  await page.goto("/summary");
  const shortcuts = page.getByRole("region", { name: "Accesos rápidos" });
  await expect(shortcuts.getByRole("link")).toHaveText(["Ver calendario", "Órdenes de trabajo"]);
});
test("UXD-43A · al volver de una fila se abre el detalle con foco", async ({ page }) => {
  await useReviewState(
    page.context(),
    route,
    { id: "owner", label: "Dueño" },
    UI_QUALITY_BASES.web,
  );
  await page.goto("/summary");
  await expect(page.locator("main:visible")).toHaveAttribute("data-page-ready", "true");
  const details = page.locator(".summary-detail");
  await details.locator("summary").first().press("Enter");
  const link = details.locator("a[data-row-link]").first();
  await link.press("Enter");
  await page.getByRole("link", { name: "Volver a Resumen", exact: true }).press("Enter");
  await expect(details).toHaveJSProperty("open", true);
  await expect(link).toBeFocused();
});

test("UXD-43A · el regreso a tareas recupera el foco en la fila", async ({ page }) => {
  await page.clock.setFixedTime(new Date(UI_QUALITY.demoNow));
  await useReviewState(
    page.context(),
    route,
    { id: "owner", label: "Dueño", demo: { persona: "owner", maintenance: "operation" } },
    UI_QUALITY_BASES.web,
  );
  await page.goto("/summary");
  const tasks = page.getByRole("list", { name: "Tareas por atender" });
  const task = tasks.getByRole("link").nth(1);
  const id = await task.getAttribute("id");
  await task.press("Enter");
  await expect(page).toHaveURL(/\/maintenance/);
  await page.goto("/summary?volverA=" + id);
  await expect(task).toBeFocused();
  await expect(task).toBeInViewport();
});
