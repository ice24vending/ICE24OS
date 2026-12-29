import { describe, expect, it } from "vitest";
import { compareReading } from "./model";

describe("UXD-39 · comparaciones de ejemplo", () => {
  const ph = {
    parameter: "pH",
    unit: "",
    reference: { min: 6.5, max: 8.5, source: "NOM-127-SSA1-2021 · tabla 1" },
  };
  it.each([6.5, 7, 8.5])("incluye el valor %s", (value) => {
    expect(compareReading({ ...ph, value })).toEqual({ label: "En rango", tone: "success" });
  });
  it.each([6.49, 8.51])("indica que %s queda fuera", (value) => {
    expect(compareReading({ ...ph, value })).toEqual({ label: "Fuera de rango", tone: "danger" });
  });
  it("no evalúa sin límite, sin lectura o con un número inválido", () => {
    for (const reading of [
      { parameter: "Ejemplo", value: 0, unit: "" },
      { ...ph, value: null },
      { ...ph, value: NaN },
    ])
      expect(compareReading(reading)).toEqual({ label: "No evaluable", tone: "nodata" });
  });
  it("distingue cero de ausencia y admite un máximo sin mínimo", () => {
    const sample = {
      parameter: "Turbidez",
      unit: "UNT",
      reference: { max: 3, source: "NOM-201-SSA1-2015 · 5.1.5.1.1" },
    };
    expect([0, 3, 3.1].map((value) => compareReading({ ...sample, value }).tone)).toEqual([
      "success",
      "success",
      "danger",
    ]);
  });
});
