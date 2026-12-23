import type { Skin } from "./art";
import { select, still } from "./motion";
import { createLocker, type View } from "./renderer";

// Optional browser owner for the single-frame renderer. The UI owns the saved selection.
export function mountLocker(
  canvas: HTMLCanvasElement,
  skins: readonly Skin[],
  id: string,
  initial: View,
  seed = 0,
) {
  let view = initial,
    active = true,
    disposed = false,
    raf = 0,
    last = -1;
  let state = still(id, performance.now());
  const room = createLocker(canvas, skins, refresh);
  function visible() {
    return active && !disposed && !document.hidden;
  }
  function paint() {
    if (!visible()) return;
    const now = performance.now();
    const frame = Math.floor((now - state.start) * 0.012);
    if (last !== frame) {
      room.draw(state, now, view, seed);
      last = frame;
    }
    if (!view.reduced) raf = requestAnimationFrame(paint);
  }
  function refresh() {
    cancelAnimationFrame(raf);
    last = -1;
    if (!visible() || view.reduced)
      state = still(state.target, performance.now());
    if (visible()) paint();
  }
  try {
    refresh();
  } catch (error) {
    // No owner will call dispose() for a room that never mounted.
    disposed = true;
    room.dispose();
    throw error;
  }
  document.addEventListener("visibilitychange", refresh);
  return {
    ready: room.ready,
    equip(next: string) {
      if (!skins.some((s) => s.id === next)) return;
      state = select(
        state,
        next,
        performance.now(),
        view.reduced || !visible(),
      );
      refresh();
    },
    update(next: View, enabled = true) {
      view = next;
      active = enabled;
      refresh();
    },
    dispose() {
      disposed = true;
      document.removeEventListener("visibilitychange", refresh);
      cancelAnimationFrame(raf);
      room.dispose();
    },
  };
}
