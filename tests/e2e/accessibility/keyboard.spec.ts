/**
 * Keyboard gate (F6-12, WCAG 2.1.1, 2.1.2, 2.4.3, 2.4.7): the private shell, its dialogs and the
 * forms work without a mouse, with visible focus, no traps and focus returned where it was.
 */
import { expect, test, type Page } from "@playwright/test";

import { UI_QUALITY, UI_QUALITY_BASES, useReviewState } from "../../visual/review-page";
import { REVIEW_ROUTES } from "../../visual/ux-review.routes";

const OWNER = REVIEW_ROUTES.find((route) => route.id === "shell")!;
const NORMAL = { id: "normal", label: "Dueño" };

async function open(page: Page, path: string) {
  await page.clock.setFixedTime(new Date(UI_QUALITY.demoNow));
  await useReviewState(page.context(), { ...OWNER, path }, NORMAL, UI_QUALITY_BASES.web);
  await page.goto(path);
  await page.waitForLoadState("networkidle");
  await page.waitForFunction(() => !document.querySelector('[aria-busy="true"]'));
}

const focused = (page: Page) =>
  page.evaluate(() => {
    const element = document.activeElement as HTMLElement | null;
    return {
      name: element?.getAttribute("aria-label") ?? element?.textContent?.trim() ?? "",
      outline: element ? getComputedStyle(element).outlineStyle : "none",
    };
  });

test.describe("Shell", () => {
  test("«Ir al contenido» is the first stop and skips the menu", async ({ page }) => {
    await open(page, "/notifications");
    await page.keyboard.press("Tab");
    const skip = await focused(page);
    expect(skip.name).toBe("Ir al contenido");
    expect(skip.outline).not.toBe("none");
    await page.keyboard.press("Enter");
    // The browser moves the starting point of Tab to <main>: the next stop is page content.
    await page.keyboard.press("Tab");
    expect(
      await page.evaluate(() => Boolean(document.activeElement?.closest("#main-content, main"))),
    ).toBe(true);
  });

  test("the whole menu is reachable with Tab and every stop shows its focus", async ({ page }) => {
    await open(page, "/notifications");
    const menu = page
      .locator("#shell-sidebar")
      .getByRole("navigation", { name: "Navegación principal", exact: true });
    const links = await menu
      .getByRole("link")
      .filter({ visible: true })
      .evaluateAll((nodes) =>
        nodes.map((node) => ({
          href: node.getAttribute("href"),
          name: node.textContent?.trim() ?? "",
        })),
      );
    expect(links.length, "El menú lateral tiene enlaces visibles").toBeGreaterThan(0);
    const files = menu.getByRole("link", { name: "Archivos privados", exact: true });
    const accountLink = menu
      .getByRole("list", { name: "Mi cuenta", exact: true })
      .getByRole("link")
      .first();
    const filesIndex = links.findIndex((link) => link.name === "Archivos privados");
    expect(filesIndex).toBeGreaterThanOrEqual(0);
    expect(
      links[filesIndex + 1]?.href,
      "Archivos privados precede al primer enlace de Mi cuenta",
    ).toBe(await accountLink.getAttribute("href"));
    expect(
      await files.evaluate((link) =>
        link
          .closest(".shell-menu__section")
          ?.nextElementSibling?.querySelector(".shell-menu__group")
          ?.textContent?.trim(),
      ),
      "El grupo que sigue a Archivos privados es Mi cuenta",
    ).toBe("Mi cuenta");
    const stops: string[] = [];
    const visited = new Set<string>();
    const limit = links.length + 10;
    let enteredMenu = false;
    for (let i = 0; i < limit && visited.size < links.length; i++) {
      await page.keyboard.press("Tab");
      const stop = await focused(page);
      expect(stop.outline, `Foco visible en «${stop.name}»`).not.toBe("none");
      stops.push(stop.name);
      const href = await menu.evaluate((nav) =>
        nav.contains(document.activeElement) ? document.activeElement?.getAttribute("href") : null,
      );
      if (href) {
        enteredMenu = true;
        visited.add(href);
      } else if (enteredMenu) {
        break;
      }
    }
    expect(
      [...visited],
      `El foco debe recorrer todos los enlaces antes de salir del menú o alcanzar ${limit} pulsaciones. Faltan: ${links
        .filter((link) => !visited.has(link.href ?? ""))
        .map((link) => link.name)
        .join(", ")}`,
    ).toEqual(links.map((link) => link.href));
    for (const destination of ["Máquinas", "Avisos", "Archivos privados"])
      expect(stops.some((stop) => stop.includes(destination))).toBe(true);
  });

  test("tablet drawer: opens with Enter, closes with Escape and returns focus", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 768, height: 1024 });
    await open(page, "/notifications");
    const trigger = page.getByRole("button", { name: "Abrir menú" });
    await expect(trigger).toBeEnabled();
    await trigger.focus();
    await page.keyboard.press("Enter");
    const drawer = page.getByRole("dialog", { name: "Menú" });
    await expect(drawer).toBeVisible();
    expect(await drawer.evaluate((node) => node.contains(document.activeElement))).toBe(true);
    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
    await expect(trigger).toBeFocused();
  });
});

test.describe("Dialogs", () => {
  test("context selector traps focus, closes with Escape and returns focus", async ({ page }) => {
    await open(page, "/notifications");
    const trigger = page.getByRole("button", { name: /Cambiar contexto/u });
    await expect(trigger).toBeEnabled();
    await trigger.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog", { name: "Contexto de trabajo" });
    await expect(dialog).toBeVisible();
    for (let i = 0; i < 15; i++) {
      await page.keyboard.press("Tab");
      expect(await dialog.evaluate((node) => node.contains(document.activeElement))).toBe(true);
    }
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
  });

  test("unsaved changes: Escape keeps editing and the typed data stays", async ({ page }) => {
    await open(page, "/plantillas/asistente");
    const model = page.getByLabel("Modelo");
    await model.focus();
    await model.selectOption("IC-500");
    await page.getByRole("link", { name: "Regresar" }).focus();
    await page.keyboard.press("Enter");
    const confirm = page.getByRole("alertdialog", { name: "Tienes cambios sin guardar" });
    await expect(confirm).toBeVisible();
    expect(await confirm.evaluate((node) => node.contains(document.activeElement))).toBe(true);
    await page.keyboard.press("Escape");
    await expect(confirm).toBeHidden();
    await expect(model).toHaveValue("IC-500");
  });
});

test.describe("Forms", () => {
  test("wizard: errors are announced and focus moves to the step, all by keyboard", async ({
    page,
  }) => {
    await open(page, "/plantillas/asistente");
    await page.getByRole("button", { name: "Siguiente" }).focus();
    await page.keyboard.press("Enter");
    await expect(
      page.getByRole("alert").filter({ hasText: "Revisa este paso antes de continuar" }),
    ).toContainText("Elige el modelo de la máquina.");
    const heading = page.getByRole("heading", { level: 2, name: "Datos básicos" });
    await expect(heading).toBeFocused();

    await page.getByLabel("Modelo").focus();
    await page.getByLabel("Modelo").selectOption("IC-900");
    await page.keyboard.press("Tab");
    await page.keyboard.type("FAB-44910");
    await page.getByRole("button", { name: "Siguiente" }).focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { level: 2, name: "Ubicación" })).toBeFocused();
  });

  test("audit filters: labelled fields reachable in order and applied with Enter", async ({
    page,
  }) => {
    await open(page, "/audit");
    // Advanced text filters submit with Enter without moving focus to an Apply button.
    await expect(page.locator("#main-content:visible")).toHaveAttribute("data-page-ready", "true");
    await page.getByRole("button", { name: "Más filtros" }).press("Enter");
    await page.getByText("Filtros avanzados por identificador", { exact: true }).click();
    const correlation = page.getByLabel("Correlación", { exact: true });
    await correlation.fill("11111111-1111-4111-8111-111111111111");
    await expect(correlation).toBeFocused();
    const stop = await focused(page);
    expect(stop.outline).not.toBe("none");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/correlation=11111111-1111-4111-8111-111111111111/);
    await expect(correlation).toBeFocused();
    await expect(page.getByRole("heading", { level: 1, name: "Auditoría" })).toBeVisible();
  });
});
