// Draw the folds row by row on the same logical grid as the kit.
export function towel(c: CanvasRenderingContext2D, phase: string, t: number) {
  const line = (x: number, y: number, w: number, h: number, color: string) => {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  };
  if (phase === "folded" || phase === "reach") {
    const x = phase === "reach" ? 237 : 240,
      y = 187;
    line(x, y, 25, 12, "#0e1528");
    line(x + 1, y + 1, 23, 10, "#bfcccf");
    line(x + 1, y + 1, 23, 3, "#f3f6f5");
    line(x + 1, y + 4, 23, 1, "#8a95a8");
    line(x + 1, y + 6, 23, 2, "#ff7a6b");
    return;
  }
  const [left, top, w, bottom] =
    phase === "bundle"
      ? ([210, 176, 40, 205] as const)
      : phase === "lap"
        ? ([173, 177, 71, 224] as const)
        : phase === "rise"
          ? ([168, 141, 87, 223] as const)
          : ([167, phase === "peek" ? 128 : 114, 86, 226] as const);
  const h = bottom - top;
  for (let j = -1; j <= h; j++) {
    const wave = Math.round(2 * Math.sin(j / 22 + t * 0.65));
    const x = left + wave + (phase === "rise" ? Math.floor(j / 7) : 0);
    const y = top + j;
    line(x, y, w + 2, 1, "#101529");
    if (j < 0 || j === h) continue;
    const stripe = j >= h - 12 && j < h - 7;
    const colors = stripe
      ? ["#ab4651", "#e96860", "#ff9181"]
      : ["#8a95a8", "#bfcccf", "#f3f6f5"];
    line(x + 1, y, w, 1, colors[1]!);
    for (let i = 0; i < w; i++) {
      const u = Math.floor((i + j * 0.18 + wave + 36) % 32);
      if (u < 6 || u > 13) line(x + 1 + i, y, 1, 1, colors[u < 6 ? 0 : 2]!);
    }
  }
}
