import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useKeyboardSafeLayout } from "@/components/match/useKeyboardSafeLayout";
import { computeStageCoverFit, resolveStageLayoutInsets } from "@/engine/stage/fitStage";

function mockLayout({
  width, height, dockTop, keyboard = 0, offsetTop = 0, dpr = 3,
}: {
  width: number;
  height: number;
  dockTop: number;
  keyboard?: number;
  offsetTop?: number;
  dpr?: number;
}) {
  vi.useFakeTimers();
  vi.stubGlobal("innerWidth", width);
  vi.stubGlobal("innerHeight", height);
  const viewport = Object.assign(new EventTarget(), { height: height - keyboard, offsetTop });
  vi.stubGlobal("visualViewport", viewport);

  const shell = document.createElement("div");
  const dock = document.createElement("div");
  const input = document.createElement("input");
  document.body.append(shell);
  shell.append(dock);
  dock.append(input);
  if (keyboard) input.focus();
  vi.spyOn(dock, "getBoundingClientRect").mockReturnValue(new DOMRect(0, dockTop, 0, height - dockTop));
  const dockRef = { current: dock };
  const shellRef = { current: shell };

  const insets = resolveStageLayoutInsets(width, height);
  const { anchors } = computeStageCoverFit({ viewportWidth: width, viewportHeight: height, dpr, insets });
  const { result } = renderHook(() => useKeyboardSafeLayout({ dockRef, shellRef, anchors, insets }));
  const frame = () => act(() => vi.advanceTimersToNextFrame());
  frame();
  return { result, shell, input, dock, viewport, anchors, insets, frame };
}

afterEach(() => {
  cleanup();
  document.body.replaceChildren();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("budgets three upward rows at 1280×800", () => {
  const { result } = mockLayout({ width: 1280, height: 800, dockTop: 560, dpr: 1 });
  expect(result.current).toEqual({
    placement: "above-card", maxVisibleRows: 3, liftPx: 0, isKeyboardOpen: false,
  });
});

it("fits two rows at 390×844 with the keyboard open without lifting the goal", () => {
  const { result, shell } = mockLayout({ width: 390, height: 844, dockTop: 332, keyboard: 336 });
  expect(result.current).toEqual({
    placement: "above-card", maxVisibleRows: 2, liftPx: 0, isKeyboardOpen: true,
  });
  expect(shell.style.getPropertyValue("--fk-kb-inset")).toBe("336px");
  expect(shell.style.getPropertyValue("--fk-hud-bottom-now")).toBe("var(--fk-hud-compact-bottom)");
});

it("lifts the stage at 360×640 within the crossbar limit", () => {
  const { result, shell, anchors, insets } = mockLayout({
    width: 360, height: 640, dockTop: 184, keyboard: 280,
  });
  expect(result.current.placement).toBe("above-card");
  expect(result.current.maxVisibleRows).toBe(2);
  expect(Math.abs(result.current.liftPx - 107)).toBeLessThanOrEqual(2);
  expect(anchors.y178 - result.current.liftPx).toBeGreaterThanOrEqual(insets.hudCompactBottom + 4);
  expect(shell.style.getPropertyValue("--fk-stage-lift")).toBe(`${result.current.liftPx}px`);
});

it("ignores sub-12 px lift and overlays the prompt when overlap exceeds 32 px", () => {
  const { result, anchors, dock, viewport, frame } = mockLayout({
    width: 390, height: 844, dockTop: 332, keyboard: 336,
  });
  vi.mocked(dock.getBoundingClientRect).mockReturnValue(new DOMRect(0, anchors.y230 + 92, 0, 164));
  viewport.dispatchEvent(new Event("resize"));
  frame();
  expect(result.current.liftPx).toBe(0);
  expect(result.current.placement).toBe("above-card");

  vi.mocked(dock.getBoundingClientRect).mockReturnValue(new DOMRect(0, 128, 0, 164));
  viewport.dispatchEvent(new Event("resize"));
  frame();
  expect(result.current.placement).toBe("above-input");
  expect(result.current.maxVisibleRows).toBe(2);
});

it("coalesces iOS pan and resize updates and accounts for the offset only once", () => {
  const { result, shell, viewport, dock, input, frame } = mockLayout({
    width: 390, height: 844, dockTop: 452, keyboard: 336, offsetTop: 120,
  });
  const inset = Number.parseFloat(shell.style.getPropertyValue("--fk-kb-inset"));
  expect(inset).toBe(216);
  expect(844 - inset - 12).toBe(120 + 508 - 12);
  expect(shell.style.getPropertyValue("--fk-vv-top")).toBe("120px");
  expect(shell.style.getPropertyValue("--fk-vv-height")).toBe("508px");
  expect(shell.style.transform).toBe("");
  expect(result.current.liftPx).toBe(0);

  vi.mocked(dock.getBoundingClientRect).mockClear();
  viewport.dispatchEvent(new Event("scroll"));
  viewport.dispatchEvent(new Event("resize"));
  viewport.dispatchEvent(new Event("resize"));
  frame();
  expect(dock.getBoundingClientRect).toHaveBeenCalledTimes(1);

  input.blur();
  frame();
  expect(result.current.isKeyboardOpen).toBe(false);
  expect(shell.style.getPropertyValue("--fk-kb-inset")).toBe("0px");
});
