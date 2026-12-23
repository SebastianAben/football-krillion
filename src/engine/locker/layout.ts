// x and y are the master image's origin in backing-store pixels.
// `side` is the CSS width on the right that a floating panel covers: the stall centres in the rest.
export function layout(width: number, height: number, dpr: number, side = 0) {
  const w = Math.round(width * dpr),
    h = Math.round(height * dpr);
  let scale = Math.floor(h / 234);
  if (scale * 128 < h / 2) scale = Math.floor(h / 138);
  scale = Math.max(1, Math.min(scale, Math.floor(w / 168)));
  const center = (w - side * dpr) / 2;
  const x = Math.round(center - 210 * scale);
  const top = Math.max(0, Math.min(110, 248 - h / scale));
  return { w, h, scale, x, y: -Math.round(top * scale) };
}
// Keep the original order for the sample roster. Larger rosters wrap cyclically.
export function pegs<T>(skins: readonly T[], target: T) {
  if (skins.length <= 4) return skins;
  const i = Math.max(0, skins.indexOf(target));
  return [...skins.slice(i), ...skins.slice(0, i)].slice(0, 4);
}
