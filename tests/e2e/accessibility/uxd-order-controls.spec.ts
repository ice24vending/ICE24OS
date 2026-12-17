import { expect, test, type Locator } from "@playwright/test";
import { contrastRatio } from "../../../packages/ui/src/tokens/contrast";
import {
  DEMO_COOKIE,
  defaultDemoState,
  encodeDemoState,
} from "../../../apps/private-web/src/server/demo/state";
import { UI_QUALITY } from "../../visual/review-page";

/** Read rendered colors, including inherited and transparent backgrounds, rather than tokens. */
async function controlColors(control: Locator, kind: "radio" | "select", focused = false) {
  return control.evaluate(
    (element, options) => {
      const rgba = (value: string) => {
        const values = value.match(/[\d.]+/g)?.map(Number);
        if (!values || values.length < 3) throw new Error(`Unsupported computed color: ${value}`);
        return [values[0]!, values[1]!, values[2]!, values[3] ?? 1];
      };
      const hex = (rgb: number[]) =>
        `#${rgb
          .slice(0, 3)
          .map((channel) => Math.round(channel).toString(16).padStart(2, "0"))
          .join("")}`;
      const background = (start: Element | null) => {
        const layers: number[][] = [];
        for (let node = start; node; node = node.parentElement)
          layers.unshift(rgba(getComputedStyle(node).backgroundColor));
        // The browser canvas is white; composite each painted layer from root to control.
        let color = [255, 255, 255];
        for (const layer of layers)
          color = color.map(
            (channel, index) => layer[index]! * layer[3]! + channel * (1 - layer[3]!),
          );
        return hex(color);
      };
      const solid = (value: string) => {
        const color = rgba(value);
        if (color[3] !== 1) throw new Error(`Expected an opaque control foreground: ${value}`);
        return hex(color);
      };
      const pairs: { name: string; foreground: string; background: string; required: number }[] =
        [];
      const focusTarget = options.kind === "radio" ? element.closest("label")! : element;
      if (options.kind === "radio") {
        const dot = element.parentElement!.querySelector(".ids-radio__dot")!;
        const label = focusTarget.querySelector(".ids-choice__label")!;
        const style = getComputedStyle(dot);
        pairs.push(
          {
            name: "Texto del radio",
            foreground: solid(getComputedStyle(label).color),
            background: background(label),
            required: 4.5,
          },
          {
            name: "Límite del radio / interior",
            foreground: solid(style.borderTopColor),
            background: background(dot),
            required: 3,
          },
          {
            name: "Límite del radio / exterior",
            foreground: solid(style.borderTopColor),
            background: background(dot.parentElement),
            required: 3,
          },
        );
        if ((element as HTMLInputElement).checked)
          pairs.push({
            name: "Indicador seleccionado",
            foreground: solid(getComputedStyle(dot, "::after").backgroundColor),
            background: background(dot),
            required: 3,
          });
      } else {
        const style = getComputedStyle(element);
        pairs.push(
          {
            name: "Texto del selector",
            foreground: solid(style.color),
            background: background(element),
            required: 4.5,
          },
          {
            name: "Límite del selector / interior",
            foreground: solid(style.borderTopColor),
            background: background(element),
            required: 3,
          },
          {
            name: "Límite del selector / exterior",
            foreground: solid(style.borderTopColor),
            background: background(element.parentElement),
            required: 3,
          },
        );
      }
      const focusStyle = getComputedStyle(focusTarget);
      if (options.focused)
        pairs.push({
          name: "Foco visible",
          foreground: solid(focusStyle.outlineColor),
          background: background(focusTarget.parentElement),
          required: 3,
        });
      return {
        pairs,
        outline: { style: focusStyle.outlineStyle, width: parseFloat(focusStyle.outlineWidth) },
      };
    },
    { kind, focused },
  );
}

for (const width of [375, 390, 768, 1280, 1440, 1920]) {
  test(`UXD-17 controls retain rendered contrast and keyboard focus at ${width}`, async ({
    page,
    context,
    baseURL,
  }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await page.clock.setFixedTime(new Date(UI_QUALITY.demoNow));
    await context.addCookies([
      {
        name: DEMO_COOKIE,
        value: encodeDemoState(defaultDemoState()),
        url: baseURL!,
        httpOnly: true,
      },
    ]);
    await page.goto("/maintenance/work-orders?view=assigned&vista=lista");
    await expect(page.locator('main[data-work-orders-ready="true"]')).toBeVisible();
    if (width < 768) await page.getByRole("button", { name: /^Filtros/ }).click();
    const state = page.getByRole("combobox", { name: "Estado", exact: true });
    const samples = [await controlColors(state, "select")];
    await state.focus();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Shift+Tab");
    await expect(state).toBeFocused();
    const focusedSelect = await controlColors(state, "select", true);
    samples.push(focusedSelect);
    const list = page.getByRole("radio", { name: "Lista", exact: true });
    const board = page.getByRole("radio", { name: "Tablero", exact: true });
    samples.push(await controlColors(list, "radio"), await controlColors(board, "radio"));
    await list.focus();
    await page.keyboard.press("ArrowRight");
    await expect(board).toBeFocused();
    await expect(board).toBeChecked();
    const focusedRadio = await controlColors(board, "radio", true);
    samples.push(focusedRadio);
    for (const sample of [focusedSelect, focusedRadio]) {
      expect(sample.outline.style).not.toBe("none");
      expect(sample.outline.width).toBeGreaterThanOrEqual(2);
    }
    const ratios = samples
      .flatMap((sample) => sample.pairs)
      .map((pair) => ({
        ...pair,
        ratio: contrastRatio(pair.foreground, pair.background),
      }));
    for (const pair of ratios)
      expect(
        pair.ratio,
        `${pair.name}: ${pair.foreground} / ${pair.background}`,
      ).toBeGreaterThanOrEqual(pair.required);
    await testInfo.attach(`uxd17-contrast-${width}`, {
      body: JSON.stringify(ratios, null, 2),
      contentType: "application/json",
    });
  });
}
