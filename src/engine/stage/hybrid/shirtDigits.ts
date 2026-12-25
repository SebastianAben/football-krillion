/**
 * PB06 mini shirt digits (PRD §5.1a, pure): 3x5 px with 1 px strokes, drawn natively for the
 * mid-size art (b44-b68). Never a scaled-down copy of the big digits. Compared with the doubled
 * 3x5 set of b96, the 2, 3, 5, 6 and 9 have open corners, so 5/6, 5/9, 6/8 and 8/9 differ by two
 * pixels or more instead of one.
 */
export const MINI_DIGITS_3X5: Readonly<Record<string, readonly string[]>> = {
  "0": ["###", "#.#", "#.#", "#.#", "###"],
  "1": [".#.", "##.", ".#.", ".#.", "###"],
  "2": ["##.", "..#", ".#.", "#..", "###"],
  "3": ["##.", "..#", ".#.", "..#", "##."],
  "4": ["#.#", "#.#", "###", "..#", "..#"],
  "5": ["###", "#..", "##.", "..#", "##."],
  "6": [".##", "#..", "###", "#.#", "###"],
  "7": ["###", "..#", ".#.", ".#.", ".#."],
  "8": ["###", "#.#", "###", "#.#", "###"],
  "9": ["###", "#.#", "###", "..#", "##."],
};

/** The digits of `n` side by side with a 1 px gap: 3x5 for one digit, 7x5 for two. */
export function miniNumberRows(n: number): readonly string[] {
  if (!Number.isInteger(n) || n < 0 || n > 99) throw new Error(`Not a shirt number: ${n}`);
  const digits = [...String(n)].map((d) => MINI_DIGITS_3X5[d]!);
  return digits[0]!.map((_, row) => digits.map((glyph) => glyph[row]).join("."));
}
