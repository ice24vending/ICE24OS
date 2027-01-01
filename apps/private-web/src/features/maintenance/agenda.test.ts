import { describe, it, expect } from "vitest";
import { activitiesBelow } from "./maintenance-calendar";
describe("actividades que aún no caben completas", () => {
  it.each<[number, number]>([
    [0, 0],
    [1, 0],
    [2, 1],
    [7, 6],
  ])("cuenta %i filas con la segunda parcialmente visible", (total, expected) => {
    const bottoms = Array.from({ length: total }, (_, index) => (index + 1) * 100);
    expect(activitiesBelow(bottoms, 150)).toBe(expected);
    expect(activitiesBelow(bottoms, 100 * total)).toBe(0);
    expect(activitiesBelow(bottoms, 99)).toBe(total);
  });
});
