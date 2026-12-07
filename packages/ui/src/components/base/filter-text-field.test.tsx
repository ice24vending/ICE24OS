// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FilterTextField } from "./filter-text-field.js";

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));

describe("FilterTextField", () => {
  it("keeps typing local and commits only the last text after a 300 ms pause", () => {
    const change = vi.fn();
    render(<FilterTextField label="Buscar máquinas" value="" onValueChange={change} />);
    const input = screen.getByRole("textbox");
    fireEvent.change(input, { target: { value: "m" } });
    wait(250);
    fireEvent.change(input, { target: { value: "máquina" } });
    expect((input as HTMLInputElement).value).toBe("máquina");
    wait(299);
    expect(change).not.toHaveBeenCalled();
    wait(1);
    expect(change.mock.calls).toEqual([["máquina"]]);
  });

  it("Enter commits once immediately and cancels the delayed call", () => {
    const change = vi.fn();
    render(<FilterTextField label="Buscar" value="" onValueChange={change} />);
    const input = screen.getByRole("textbox");
    fireEvent.change(input, { target: { value: "folio" } });
    fireEvent.keyDown(input, { key: "Enter" });
    fireEvent.keyDown(input, { key: "Enter" });
    wait(1000);
    expect(change.mock.calls).toEqual([["folio"]]);
  });

  it("cancels pending text when an external filter is restored or the field unmounts", () => {
    const change = vi.fn();
    const { rerender, unmount } = render(
      <FilterTextField label="Buscar" value="uno" onValueChange={change} />,
    );
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "pendiente" } });
    rerender(<FilterTextField label="Buscar" value="dos" onValueChange={change} />);
    expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe("dos");
    wait(500);
    expect(change).not.toHaveBeenCalled();
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "sin enviar" } });
    unmount();
    wait(500);
    expect(change).not.toHaveBeenCalled();
  });

  it("preserves newer typing when navigation acknowledges the previous submitted text", () => {
    const change = vi.fn();
    const { rerender } = render(<FilterTextField label="Buscar" value="" onValueChange={change} />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "m" } });
    wait(300);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "máquina" } });
    rerender(<FilterTextField label="Buscar" value="m" onValueChange={change} />);
    expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe("máquina");
    wait(300);
    expect(change.mock.calls).toEqual([["m"], ["máquina"]]);
  });

  it("clears unsubmitted text through resetKey even when the applied value is unchanged", () => {
    const change = vi.fn();
    const { rerender } = render(
      <FilterTextField label="Buscar" value="" resetKey={0} onValueChange={change} />,
    );
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "pendiente" } });
    wait(150);
    rerender(<FilterTextField label="Buscar" value="" resetKey={1} onValueChange={change} />);
    expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe("");
    wait(500);
    expect(change).not.toHaveBeenCalled();
  });

  it("does not commit partial IME composition or pending text after becoming disabled", () => {
    const change = vi.fn();
    const { rerender } = render(<FilterTextField label="Buscar" value="" onValueChange={change} />);
    const input = screen.getByRole("textbox");
    fireEvent.compositionStart(input);
    fireEvent.change(input, { target: { value: "東京" } });
    fireEvent.keyDown(input, { key: "Enter", isComposing: true });
    wait(500);
    expect(change).not.toHaveBeenCalled();
    fireEvent.compositionEnd(input);
    wait(300);
    expect(change.mock.calls).toEqual([["東京"]]);
    fireEvent.change(input, { target: { value: "otro" } });
    rerender(<FilterTextField label="Buscar" value="" onValueChange={change} disabled />);
    wait(500);
    expect(change).toHaveBeenCalledTimes(1);
  });
});
