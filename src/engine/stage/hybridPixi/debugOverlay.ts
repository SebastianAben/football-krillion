/**
 * PB05c S5 debug overlay (lab tab + `/?debug=1&hybrid=all&hybridOverlay=1`): the PAR guides, an
 * optional phone-crop shade outside `STAGE_PROTECTED_RECT`, and the renderer-exact boxes of every
 * drawn actor (mates cyan, rivals red, keeper green, goal frame white, ball orange). A box that
 * leaves the PAR is drawn magenta. One `Graphics`, redrawn only when the box list changes.
 */
import { Container, Graphics } from "pixi.js";
import { STAGE_PROTECTED_RECT } from "../fitStage";
import type { ScreenBox } from "../hybrid/framingCheck";

export type HybridDebugBoxKind = "mate" | "rival" | "keeper" | "goal" | "ball";

export interface HybridDebugBox extends ScreenBox {
  readonly kind: HybridDebugBoxKind;
}

const COLORS: Readonly<Record<HybridDebugBoxKind, number>> = {
  mate: 0x38cfe8,
  rival: 0xe84c3d,
  keeper: 0x3cb987,
  goal: 0xf9f9f6,
  ball: 0xff7a2f,
};
const OVERFLOW = 0xff5fc8;
const PAR_COLOR = 0xfbd65d;

export class HybridDebugOverlay {
  readonly container = new Container();
  private readonly graphics = new Graphics();
  private lastKey = "";
  phoneCrop = false;

  constructor() {
    this.container.label = "hybrid_debug_overlay";
    this.container.addChild(this.graphics);
  }

  /** `offsetX/Y`: the world container's shake/punch offset, so boxes stay on their sprites. */
  draw(boxes: readonly HybridDebugBox[], offsetX = 0, offsetY = 0): void {
    const key = `${this.phoneCrop}|${offsetX}|${offsetY}|${boxes
      .map((b) => `${b.kind}${Math.round(b.left)},${Math.round(b.top)},${Math.round(b.right)},${Math.round(b.bottom)}`)
      .join(";")}`;
    if (key === this.lastKey) return;
    this.lastKey = key;
    const g = this.graphics.clear();
    const par = STAGE_PROTECTED_RECT;
    if (this.phoneCrop) {
      g.rect(-64, -64, par.left + 64, 488).fill({ color: 0x0e1528, alpha: 0.55 });
      g.rect(par.right, -64, 704 - par.right, 488).fill({ color: 0x0e1528, alpha: 0.55 });
      g.rect(par.left, -64, par.right - par.left, par.top + 64).fill({ color: 0x0e1528, alpha: 0.55 });
      g.rect(par.left, par.bottom, par.right - par.left, 424 - par.bottom).fill({ color: 0x0e1528, alpha: 0.55 });
    }
    g.rect(par.left, par.top, par.right - par.left, par.bottom - par.top).stroke({ width: 1, color: PAR_COLOR, alignment: 1 });
    for (const box of boxes) {
      const left = Math.round(box.left + offsetX);
      const top = Math.round(box.top + offsetY);
      const right = Math.round(box.right + offsetX);
      const bottom = Math.round(box.bottom + offsetY);
      const out = left < par.left || right > par.right || top < par.top || bottom > par.bottom;
      g.rect(left, top, Math.max(1, right - left), Math.max(1, bottom - top))
        .stroke({ width: 1, color: out ? OVERFLOW : COLORS[box.kind], alignment: 1 });
    }
  }

  clear(): void {
    this.lastKey = "";
    this.graphics.clear();
  }

  destroy(): void {
    this.container.destroy({ children: true });
  }
}
