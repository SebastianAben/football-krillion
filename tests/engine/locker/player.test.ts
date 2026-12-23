import { afterEach, expect, it, vi } from "vitest";
import { mountLocker } from "@/engine/locker/player";
import { SYNTHETIC_FIXTURE_SKINS as skins } from "@/repositories/local/syntheticFixtures";
const draw = vi.fn();
vi.mock("@/engine/locker/renderer", () => ({
  createLocker: () => ({ draw, dispose: vi.fn() }),
}));
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
it("suspends on leave or hide, commits the last target, and stops after disposal", () => {
  let hidden = false;
  vi.spyOn(document, "hidden", "get").mockImplementation(() => hidden);
  const callbacks = new Set<FrameRequestCallback>();
  vi.stubGlobal("requestAnimationFrame", (f: FrameRequestCallback) => {
    callbacks.add(f);
    return 1;
  });
  vi.stubGlobal("cancelAnimationFrame", () => callbacks.clear());
  const view = {
    width: 390,
    height: 468,
    dpr: 1,
    theme: "matchday",
    reduced: false,
  } as const;
  const room = mountLocker(
    document.createElement("canvas"),
    skins,
    skins[0]!.id,
    view,
  );
  room.equip(skins[1]!.id);
  expect(callbacks.size).toBe(1);
  hidden = true;
  document.dispatchEvent(new Event("visibilitychange"));
  expect(callbacks.size).toBe(0);
  hidden = false;
  document.dispatchEvent(new Event("visibilitychange"));
  expect(draw.mock.lastCall?.[0].shown).toBe(skins[1]!.id);
  room.update(view, false);
  expect(callbacks.size).toBe(0);
  room.update({ ...view, reduced: true });
  expect(callbacks.size).toBe(0);
  room.update(view);
  expect(callbacks.size).toBe(1);
  room.dispose();
  document.dispatchEvent(new Event("visibilitychange"));
  expect(callbacks.size).toBe(0);
});
