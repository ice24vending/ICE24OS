import { expect, test, type Page } from "@playwright/test";
import { UI_QUALITY, UI_QUALITY_BASES, useReviewState } from "../../visual/review-page";
import { REVIEW_ROUTES, type ReviewState } from "../../visual/ux-review.routes";
import { demoIds } from "../../../apps/private-web/src/server/demo/fixtures";
import { seriousViolations } from "./axe";

const route = REVIEW_ROUTES.find((item) => item.id === "avisos")!;
const owner: ReviewState = { id: "normal", label: "Dueño" };
const announcement: ReviewState = {
  id: "alerta",
  label: "Alerta crítica",
  demo: { maintenance: "alert-announcement" },
};
const detail = `/notifications/${demoIds.notification(3)}`;

async function open(page: Page, path: string, state: ReviewState = owner) {
  await page.clock.setFixedTime(new Date(UI_QUALITY.demoNow));
  await useReviewState(page.context(), route, state, UI_QUALITY_BASES.web);
  await page.goto(path);
  await expect(page.locator(`main#main-content[data-page-ready="true"]`)).toHaveCount(1);
}
const reads = (page: Page) => {
  const sent: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && /\/api\/notifications\/[^/]+\/read$/u.test(request.url()))
      sent.push(request.url());
  });
  return sent;
};

test.describe("UXD-18 · Avisos", () => {
  for (const size of [
    { width: 375, zoom: 1 },
    { width: 390, zoom: 1 },
    { width: 768, zoom: 1 },
    { width: 1280, zoom: 1 },
    { width: 1280, zoom: 2 },
    { width: 1440, zoom: 1 },
    { width: 1920, zoom: 1 },
  ])
    for (const [path, title] of [
      ["/notifications", "Avisos · ICE24 OS"],
      [detail, /^Mantenimiento próximo: .+ · ICE24 OS$/u],
      [`/notifications/${demoIds.notification(999)}`, "Aviso · ICE24 OS"],
    ] as const)
      test(`${path} accesible a ${size.width} y zoom ${size.zoom}`, async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: 900 });
        await open(page, path);
        if (size.zoom === 2)
          await page.evaluate(() => {
            document.documentElement.style.zoom = "2";
          });
        await expect(page).toHaveTitle(title);
        await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
        await expect
          .poll(() =>
            page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
          )
          .toBe(true);
        expect(await seriousViolations(page)).toEqual([]);
        if (size.width === 375 || size.width === 390) {
          const small = await page
            .locator("main button:visible, main a:visible")
            .evaluateAll((elements) =>
              elements
                .filter((el) => el.getBoundingClientRect().height < 44)
                .map((el) => el.textContent),
            );
          expect(small).toEqual([]);
        }
      });

  test("from 1280 px the detail opens beside the list without leaving the page", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const sent = reads(page);
    await open(page, "/notifications");
    const panel = page.getByRole("region", { name: "Detalle del aviso" });
    await expect(panel).toHaveCount(0);
    expect(sent).toEqual([]);
    const link = page.getByRole("link", { name: "Ver detalle" }).first();
    await link.click();
    await expect(page).toHaveURL(/\/notifications$/u);
    await expect(panel.getByRole("heading", { name: "Detalle del aviso" })).toBeFocused();
    await expect(panel).toContainText("Ocurrió");
    await expect(link).toHaveAttribute("aria-current", "true");
    await expect(link).toHaveAttribute("aria-controls", "alert-panel");
    // UXD-24: the list is not inert; another alert opens without closing this one.
    const second = page.getByRole("link", { name: "Ver detalle" }).nth(1);
    await second.click();
    await expect(second).toHaveAttribute("aria-current", "true");
    await expect(panel.getByRole("heading", { name: "Detalle del aviso" })).toBeFocused();
    await expect(page.locator("main [inert]")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(panel).toHaveCount(0);
    await expect(second).toBeFocused();
    await second.click();
    await panel.getByRole("link", { name: "Abrir página" }).click();
    await expect(page).toHaveURL(/\/notifications\/[0-9a-f-]{36}$/u);
    await expect(page.locator(`main#main-content[data-page-ready="true"]`)).toHaveCount(1);
    await page.getByRole("link", { name: "Volver a avisos" }).click();
    await expect(second).toBeFocused();
    // Nothing is marked read until a person opens an unread alert.
    expect(sent.length).toBeLessThanOrEqual(1);
  });

  test("below 1280 px «Ver detalle» opens the route and «Volver» restores filter and focus", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 768, height: 1024 });
    const prefetched: string[] = [];
    page.on("request", (request) => {
      if (/\/notifications\/[0-9a-f-]{36}/u.test(request.url())) prefetched.push(request.url());
    });
    await open(page, "/notifications?filtro=resueltas");
    await expect(page.getByRole("region", { name: "Detalle del aviso" })).toHaveCount(0);
    // A plain link: the detail is never prefetched, so it cannot be marked read in advance.
    expect(prefetched).toEqual([]);
    const link = page.getByRole("link", { name: "Ver detalle" }).first();
    const id = await link.getAttribute("id");
    await link.click();
    await expect(page).toHaveURL(/\/notifications\/[0-9a-f-]{36}\?filtro=resueltas$/u);
    await expect(page.locator(`main#main-content[data-page-ready="true"]`)).toHaveCount(1);
    await expect(page.locator(".alert-detail-page .ids-breadcrumbs")).toBeHidden();
    await expect(page.getByRole("link", { name: "Volver a avisos", exact: true })).toHaveCount(1);
    await page.getByRole("link", { name: "Volver a avisos" }).click();
    await expect(page).toHaveURL(/\/notifications\?filtro=resueltas$/u);
    await expect(page.locator(`[id="${id}"]`)).toBeFocused();
  });

  test("one set of six filters preserves the pinned destination and identifies the active filter", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page, "/notifications", announcement);
    const filters = page.getByRole("radiogroup", { name: "Filtrar alertas" });
    await expect(filters.getByRole("radio")).toHaveCount(6);
    await filters.getByRole("radio", { name: /^Críticas sin enterado(?: \(\d+\))?$/u }).click();
    await expect(page).toHaveURL(/filtro=criticas-sin-enterado/u);
    await expect(page.locator(`main#main-content[data-page-ready="true"]`)).toHaveCount(1);
    await expect(
      filters.getByRole("radio", { name: /^Críticas sin enterado(?: \(\d+\))?$/u }),
    ).toBeChecked();
    await expect(page.locator(".alert-row")).toHaveCount(1);
    await filters.getByRole("radio", { name: "Todas", exact: true }).click();
    await expect(page).toHaveURL(/\/notifications$/u);
    await expect(filters.getByRole("radio", { name: "Todas", exact: true })).toBeChecked();
  });

  for (const width of [1440, 768])
    test(`«Marcar enterado» is announced once and keeps focus (SR-05 C6) at ${width}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await open(page, "/notifications", announcement);
      const detailLink = page.getByRole("link", { name: "Ver detalle", exact: true }).first();
      const detailUrl = new URL((await detailLink.getAttribute("href"))!, page.url()).href;
      await detailLink.click();
      // Mobile navigation awaits the explicit read. The list is already hydrated, so its
      // readiness marker cannot prove that the destination's live region has mounted.
      if (width < 1280) await expect(page).toHaveURL(detailUrl);
      await expect(page.locator(`main#main-content[data-page-ready="true"]`)).toHaveCount(1);
      await expect(page.locator(".alert-card .alert-detail")).toBeVisible();
      const region = page.locator(".alert-message");
      await expect(region).toHaveText("");
      const original = await region.elementHandle();
      await page.getByRole("button", { name: "Marcar enterado" }).first().click();
      await expect(region).toContainText("El cambio quedó auditado");
      expect(await original!.evaluate((node) => node.isConnected)).toBe(true);
      // The confirmation lives in one region only.
      await expect(page.getByRole("status").filter({ hasText: "quedó auditado" })).toHaveCount(1);
      expect(
        await page.evaluate(
          () => document.activeElement !== document.body && document.activeElement?.closest("main"),
        ),
      ).toBeTruthy();
    });

  test("a read-only account does not read on mount and can explicitly request reading", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 768, height: 1024 });
    const sent = reads(page);
    await open(page, `/notifications/${demoIds.notification(2)}`, {
      id: "lectura",
      label: "Lectura",
      demo: { mode: "READ_ONLY" },
    });
    await expect(page.getByRole("heading", { level: 1 })).not.toHaveText("Aviso");
    expect(sent).toEqual([]);
    await page.getByRole("button", { name: "Marcar leída", exact: true }).click();
    // A refused read must not pretend that the server recorded it.
    await expect.poll(() => sent.length).toBe(1);
    await expect(page.locator('.ids-alert[data-status="unread"]')).toBeVisible();
  });

  for (const persona of ["technician", "readonly", "admin"] as const)
    test(`${persona} sees the center and detail without forbidden actions`, async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await open(page, "/notifications", { id: persona, label: persona, demo: { persona } });
      await expect(page.locator('[data-state="forbidden"]')).toHaveCount(0);
      await expect(page.getByRole("radio", { name: /^En atención(?: \(\d+\))?$/u })).toBeVisible();
      await page.goto(detail);
      await expect(page.locator(`main#main-content[data-page-ready="true"]`)).toHaveCount(1);
      await expect(page.locator('[data-state="forbidden"]')).toHaveCount(0);
    });
});
