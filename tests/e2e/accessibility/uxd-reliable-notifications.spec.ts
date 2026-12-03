import { expect, test, type Page } from "@playwright/test";
import { demoIds } from "../../../apps/private-web/src/server/demo/fixtures";
import { UI_QUALITY, UI_QUALITY_BASES, useReviewState } from "../../visual/review-page";
import { REVIEW_ROUTES } from "../../visual/ux-review.routes";
import { seriousViolations } from "./axe";

const route = REVIEW_ROUTES.find((item) => item.id === "avisos")!;
const widths = [375, 390, 768, 1280, 1440, 1920];
const ready = (page: Page) =>
  expect(page.locator('main#main-content[data-page-ready="true"]')).toHaveCount(1);
const name = (label: string) => new RegExp(`^${label}(?:\\s*\\d+)?$`, "u");
const captureMutations = (page: Page) => {
  const mutations: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && /\/api\/notifications\/[^/]+\//u.test(request.url()))
      mutations.push(new URL(request.url()).pathname);
  });
  return mutations;
};

for (const width of widths) {
  test.describe(`UXD-18 reliable notifications ${width}`, () => {
    test.use({ viewport: { width, height: 900 } });
    test.beforeEach(async ({ page }) => {
      await page.clock.setFixedTime(new Date(UI_QUALITY.demoNow));
      await useReviewState(
        page.context(),
        route,
        {
          id: "alerta",
          label: "Dueño",
          demo: { maintenance: "alert-announcement" },
        },
        UI_QUALITY_BASES.web,
      );
    });

    test("mount, focus, all filters, refresh and resize preserve explicit action intent", async ({
      page,
    }) => {
      const mutations = captureMutations(page);
      await page.goto("/notifications");
      await ready(page);
      await page.getByRole("link", { name: "Ver detalle", exact: true }).first().focus();
      expect(mutations).toEqual([]);
      const filters = page.getByRole("group", { name: "Filtrar alertas" });
      for (const [label, filter, ids] of [
        ["Críticas sin enterado", "criticas-sin-enterado", [2]],
        ["Críticas", "criticas", [2]],
        ["No enteradas", "no-enteradas", [2, 3]],
        ["En atención", "en-atencion", []],
        ["Resueltas", "resueltas", [4]],
        ["Todas", "todas", [2, 3, 4]],
      ] as const) {
        await filters.getByRole("button", { name: name(label) }).click();
        await expect(page).toHaveURL(
          filter === "todas" ? /\/notifications$/u : new RegExp(`filtro=${filter}$`, "u"),
        );
        await expect(page.getByRole("button", { name: /Actualizar/u })).toBeEnabled();
        await expect(page.locator(".alert-row")).toHaveCount(ids.length);
        for (const id of ids)
          await expect(page.locator(`#fila-${demoIds.notification(id)}`)).toBeVisible();
        await expect(filters.getByRole("button", { name: name(label) })).toHaveAttribute(
          "aria-pressed",
          "true",
        );
        expect(mutations).toEqual([]);
      }
      await page.getByRole("button", { name: /Actualizar/u }).click();
      await expect(page.getByRole("button", { name: /Actualizar/u })).toBeEnabled();
      await page.setViewportSize({ width: width < 1280 ? 1440 : 390, height: 700 });
      await page.setViewportSize({ width, height: 900 });
      await expect(page.locator('.alert-row [aria-current="true"]')).toHaveCount(0);
      expect(mutations).toEqual([]);
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
        .toBe(true);
      expect(await seriousViolations(page)).toEqual([]);
    });

    test("keyboard selection remains distinct from reading and restores mobile context", async ({
      page,
    }) => {
      const mutations = captureMutations(page);
      await page.goto("/notifications?filtro=no-enteradas");
      await ready(page);
      // This fixture is already read, but is not acknowledged: opening it must not mutate it.
      const link = page.locator(`#fila-${demoIds.notification(3)}`);
      await link.focus();
      await page.keyboard.press("Enter");
      if (width >= 1280) {
        const panel = page.getByRole("complementary", { name: "Detalle del aviso" });
        await expect(panel).toContainText("Mantenimiento próximo:");
        await expect(link).toHaveAttribute("aria-current", "true");
        await expect(link).toHaveAttribute("aria-controls", "alert-panel");
        await expect(panel.getByRole("heading", { name: "Detalle del aviso" })).toBeFocused();
        await page.getByRole("button", { name: /Actualizar/u }).click();
        await expect(page.getByRole("button", { name: /Actualizar/u })).toBeEnabled();
        await expect(link).toHaveAttribute("aria-current", "true");
        await expect(panel).toContainText("Mantenimiento próximo:");
        await panel.getByRole("button", { name: "Marcar enterado", exact: true }).focus();
        const fullyVisible = await panel
          .getByRole("button", { name: "Marcar enterado", exact: true })
          .evaluate((button) => {
            const box = button.getBoundingClientRect();
            return (
              box.width >= 44 &&
              box.height >= 44 &&
              box.left >= 0 &&
              box.right <= innerWidth &&
              button.contains(
                document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2),
              )
            );
          });
        expect(fullyVisible).toBe(true);
      } else {
        await expect(page).toHaveURL(
          new RegExp(`/notifications/${demoIds.notification(3)}\\?filtro=no-enteradas$`, "u"),
        );
        await ready(page);
        await expect(
          page.getByRole("button", { name: "Marcar enterado", exact: true }),
        ).toBeVisible();
        await expect(page.locator(".alert-detail-page .ids-breadcrumbs")).toBeHidden();
        await expect(
          page.getByRole("main").getByRole("link", { name: "Avisos", exact: true }),
        ).toHaveCount(0);
        await expect(page.getByRole("link", { name: "Volver a avisos", exact: true })).toHaveCount(
          1,
        );
        await page.getByRole("link", { name: "Volver a avisos", exact: true }).click();
        await expect(page).toHaveURL(/\/notifications\?filtro=no-enteradas$/u);
        await expect(link).toBeFocused();
      }
      expect(mutations).toEqual([]);
      expect(await seriousViolations(page)).toEqual([]);
    });
  });
}

test("UXD-18 direct unread detail and reload never record a read automatically", async ({
  page,
}) => {
  const mutations = captureMutations(page);
  await page.clock.setFixedTime(new Date(UI_QUALITY.demoNow));
  await useReviewState(
    page.context(),
    route,
    { id: "normal", label: "Dueño" },
    UI_QUALITY_BASES.web,
  );
  await page.goto(`/notifications/${demoIds.notification(2)}`);
  await ready(page);
  await expect(page.getByRole("button", { name: "Marcar leída", exact: true })).toBeVisible();
  expect(mutations).toEqual([]);
  await page.reload();
  await ready(page);
  await expect(page.locator('.ids-alert[data-status="unread"]')).toBeVisible();
  expect(mutations).toEqual([]);
});

test("UXD-18 demo confirms explicit reading and keeps the row and panel read after refresh", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.clock.setFixedTime(new Date(UI_QUALITY.demoNow));
  await useReviewState(
    page.context(),
    route,
    {
      id: "alerta",
      label: "Dueño",
      demo: { maintenance: "alert-announcement" },
    },
    UI_QUALITY_BASES.web,
  );
  const mutations = captureMutations(page);
  await page.goto("/notifications");
  await ready(page);
  const id = demoIds.notification(2);
  const row = page.locator(".alert-row").filter({ has: page.locator(`#fila-${id}`) });
  await expect(row).toHaveAttribute("data-status", "unread");
  expect(mutations).toEqual([]);
  const responsePromise = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" &&
      new URL(response.url()).pathname === `/api/notifications/${id}/read`,
  );
  await row.getByRole("link", { name: "Ver detalle", exact: true }).click();
  const response = await responsePromise;
  expect(response.status()).toBe(200);
  const confirmed = await response.json();
  expect(confirmed).toMatchObject({
    id,
    status: "read",
    pinned: true,
    readAt: UI_QUALITY.demoNow,
    acknowledgedAt: null,
    resolvedAt: null,
    audit: { version: 2 },
  });
  // Wait for all post-action queries too: a stale demo GET must not undo the confirmation.
  await expect(page.getByRole("button", { name: /Actualizar/u })).toBeEnabled();
  const panel = page.getByRole("complementary", { name: "Detalle del aviso" });
  await expect(row).toHaveAttribute("data-status", "read");
  await expect(panel.locator('.ids-alert[data-status="read"]')).toBeVisible();
  await expect(
    panel
      .locator(".alert-detail > div")
      .filter({ has: page.locator("dt", { hasText: /^Leída$/u }) })
      .locator("time"),
  ).toHaveAttribute("datetime", confirmed.readAt);
  await expect(
    page.getByText(/No se pudo registrar la lectura|No se pudo marcar como leída/u),
  ).toHaveCount(0);
  await expect(row.locator(".alert-row-pinned")).toBeVisible();
  expect(mutations).toEqual([`/api/notifications/${id}/read`]);
});

test("UXD-18 mobile return restores the filter, source page cursor and row focus", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.setFixedTime(new Date(UI_QUALITY.demoNow));
  await useReviewState(
    page.context(),
    route,
    { id: "normal", label: "Dueño" },
    UI_QUALITY_BASES.web,
  );
  // Limit the first client response to one real demo row. Its real UUID cursor also works
  // on the server-rendered return route, so this exercises the actual return/focus contract.
  await page.route("**/api/notifications?*", async (requestRoute) => {
    const params = new URL(requestRoute.request().url()).searchParams;
    if (params.get("unacknowledged") !== "true" || params.has("cursor"))
      return requestRoute.continue();
    const response = await requestRoute.fetch();
    const body = await response.json();
    await requestRoute.fulfill({
      response,
      json: {
        ...body,
        items: body.items.slice(0, 1),
        page: { hasMore: true, nextCursor: body.items[0].id },
      },
    });
  });
  await page.goto("/notifications?filtro=no-enteradas");
  await ready(page);
  await page.getByRole("button", { name: /Actualizar/u }).click();
  await expect(page.locator(".alert-row")).toHaveCount(1);
  await page.getByRole("button", { name: "Cargar más alertas", exact: true }).click();
  const link = page.locator(`#fila-${demoIds.notification(3)}`);
  await expect(link).toBeVisible();
  await link.click();
  await ready(page);
  await expect(page).toHaveURL(
    new RegExp(
      `/notifications/${demoIds.notification(3)}\\?filtro=no-enteradas&cursor=${demoIds.notification(2)}$`,
      "u",
    ),
  );
  await page.getByRole("link", { name: "Volver a avisos", exact: true }).click();
  await ready(page);
  await expect(page).toHaveURL(
    new RegExp(`/notifications\\?filtro=no-enteradas&cursor=${demoIds.notification(2)}$`, "u"),
  );
  await expect(link).toBeFocused();
});
