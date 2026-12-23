import { Graphics } from "pixi.js";
import { projectPitch } from "../../pitchProjection";
import { PixelBuffer } from "../../pixelArtFactory";
import { ballPath, FLIGHT, IMPACT } from "../../hybrid/scenes/scene13";
import { pitchPoint, sceneDepth } from "../../hybrid/scenes/types";
import type { SceneFxFactory } from "./types";
const INK = "#0E1528";
/** Sports bottle, `h` px long, turned by `deg`. */
function bottleArt(h: number, deg: number): PixelBuffer {
  const w = Math.max(3, Math.round(h * 0.46)),
    c = h + 6,
    buf = new PixelBuffer(c, c),
    m = (c - 1) / 2;
  const a = (deg * Math.PI) / 180,
    ca = Math.cos(a),
    sa = Math.sin(a);
  const inside = (x: number, y: number) => {
    const u = (x - m) * ca + (y - m) * sa,
      v = -(x - m) * sa + (y - m) * ca;
    if (Math.abs(v) > h / 2) return null;
    const t = (v + h / 2) / h,
      half = t < 0.18 ? w * 0.24 : t < 0.3 ? w * 0.38 : w / 2;
    return Math.abs(u) <= half ? ([u / (w / 2), t] as const) : null;
  };
  for (let y = 0; y < c; y += 1)
    for (let x = 0; x < c; x += 1) {
      const p = inside(x, y);
      if (p)
        buf.setPixel(
          x,
          y,
          p[1] < 0.2 ? "#FF7A2F" : p[1] > 0.45 && p[1] < 0.75 ? "#00D9FF" : p[0] > 0.35 ? "#BBC5C9" : "#F9F9F6",
        );
      else if (inside(x - 1, y) || inside(x + 1, y) || inside(x, y - 1) || inside(x, y + 1)) buf.setPixel(x, y, INK);
    }
  return buf;
}

export const createScene13Fx: SceneFxFactory = (tools) => {
  const trailFront = new Graphics();
  const layer = tools.host.onPitch;
  layer.addChild(trailFront);
  return {
    destroy() {
      trailFront.destroy();
    },
    apply({ wallMs: ms, reducedMotion, frame, keeper }) {
      const cam = frame.camera;
      for (const prop of frame.props) {
        const p = projectPitch(pitchPoint(prop), cam);
        if (!p.visible) continue;
        const held = prop.kind === "held";
        const a = (prop.rot * Math.PI) / 180;
        const x = held && keeper ? keeper.hand.x + Math.sin(a) * p.scale * 0.085 : p.screenX;
        const y = held && keeper ? keeper.hand.y - Math.cos(a) * p.scale * 0.119 : p.screenY;
        const h = held
          ? Math.max(8, Math.round(p.scale * 0.31))
          : Math.max(12, Math.min(19, Math.round(p.scale * 0.52)));
        const q = ((Math.round(prop.rot / 22.5) % 16) + 16) % 16;
        const t = tools.texture("bottle" + h + ":" + q, () => bottleArt(h, q * 22.5));
        if (!held) tools.shadow(prop.x, prop.z, prop.y, 0.3, cam);
        tools.sprite(layer, t, x - t.width / 2, y - t.height / 2, sceneDepth(prop.z) + 3);
      }
      trailFront.clear();
      if (ms <= FLIGHT + 20 || ms >= IMPACT) return;
      const b = frame.ball,
        d = b.sizePx;
      const p = projectPitch(pitchPoint(b), cam);
      const at = { x: p.screenX, y: p.screenY };
      trailFront.zIndex = sceneDepth(b.z) + 1;
      const n = reducedMotion ? 10 : 34;
      for (let i = n; i >= 1; i -= 1) {
        const q = ballPath(Math.max(FLIGHT, ms - i * 5.5), reducedMotion),
          s = projectPitch({ xM: q.x, yM: q.y, zM: q.z }, cam);
        if (!s.visible || s.depthM < 5) continue;
        const u = 1 - i / (n + 1),
          w = Math.max(1, Math.min(d * 0.5, Math.round(d * 0.55 * u)));
        if (Math.hypot(s.screenX - at.x, s.screenY - at.y) < d / 2 + w / 2 - 1) continue;
        trailFront
          .rect(Math.round(s.screenX - w / 2), Math.round(s.screenY - w / 2), Math.round(w), Math.round(w))
          .fill(i > n * 0.6 ? 0x9e2578 : 0xff5fc8);
        if (w >= 5)
          trailFront
            .rect(Math.round(s.screenX - w / 4), Math.round(s.screenY - w / 4), Math.round(w / 2), Math.round(w / 2))
            .fill(0xfafae0);
      }
    },
  };
};
