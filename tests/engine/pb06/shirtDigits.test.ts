/** PB06 / PRD §5.1a: the 3x5 mini digits are complete and cannot be mistaken for each other. */
import { describe, expect, it } from "vitest";
import { PIXEL_FONT_4X7_CONDENSED } from "@/engine/stage/pixelArtFactory";
import { MINI_DIGITS_3X5, miniNumberRows } from "@/engine/stage/hybrid/shirtDigits";

const pixels = (rows: readonly string[]) => rows.join("");
const difference = (a: string, b: string) => [...a].filter((c, i) => c !== b[i]).length;

describe("PB06 mini shirt digits", () => {
  it("has ten 3x5 digits that use the whole box", () => {
    expect(Object.keys(MINI_DIGITS_3X5).sort()).toEqual([..."0123456789"]);
    for (const [digit, rows] of Object.entries(MINI_DIGITS_3X5)) {
      expect(rows, digit).toHaveLength(5);
      for (const row of rows) expect(row, digit).toMatch(/^[#.]{3}$/);
      expect(rows[0], digit).toContain("#");
      expect(rows[4], digit).toContain("#");
      for (const col of [0, 2]) expect(rows.some((row) => row[col] === "#"), `${digit} col ${col}`).toBe(true);
    }
  });

  it("keeps every pair of digits at least two pixels apart, except 0 and 8 (the middle bar)", () => {
    const all = Object.entries(MINI_DIGITS_3X5);
    for (const [a, rowsA] of all) {
      for (const [b, rowsB] of all) {
        if (a >= b) continue;
        const min = a + b === "08" ? 1 : 2;
        expect(difference(pixels(rowsA), pixels(rowsB)), `${a} / ${b}`).toBeGreaterThanOrEqual(min);
      }
    }
  });

  it("writes 0-99 without a repeated picture and refuses anything else", () => {
    const pictures = Array.from({ length: 100 }, (_, n) => miniNumberRows(n));
    expect(new Set(pictures.map(pixels)).size).toBe(100);
    pictures.forEach((rows, n) => expect(rows.map((r) => r.length)).toEqual(Array(5).fill(n < 10 ? 3 : 7)));
    expect(miniNumberRows(47)).toEqual(["#.#.###", "#.#...#", "###..#.", "..#..#.", "..#..#."]);
    for (const bad of [-1, 100, 7.5, NaN]) expect(() => miniNumberRows(bad)).toThrow(/Not a shirt number/);
  });

  it("keeps every pair of the 4x7 digits (b68) at least two pixels apart", () => {
    const all = Object.entries(PIXEL_FONT_4X7_CONDENSED);
    expect(all).toHaveLength(10);
    for (const [a, rowsA] of all) {
      for (const [b, rowsB] of all) {
        if (a < b) expect(difference(pixels(rowsA), pixels(rowsB)), `${a} / ${b}`).toBeGreaterThanOrEqual(2);
      }
    }
  });
});
