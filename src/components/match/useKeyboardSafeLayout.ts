"use client";

import { useLayoutEffect, useState, type RefObject } from "react";
import type { StageCoverFitAnchors, StageLayoutInsets } from "@/contracts/stage";
import { isTextInputFocused } from "@/engine/stage/fitStage";
import { readStageLayoutInsets } from "@/ui/tokens";

export type SuggestionPlacement = "above-card" | "above-input";

interface KeyboardSafeLayoutOptions {
  readonly dockRef: RefObject<HTMLElement | null>;
  readonly shellRef: RefObject<HTMLElement | null>;
  readonly anchors: StageCoverFitAnchors | null;
  readonly insets?: StageLayoutInsets;
  readonly isPhone?: boolean;
  readonly dockOpen?: boolean;
  readonly reportLift?: boolean;
}

const ROW_HEIGHT = 44;
const LIST_PADDING = 8;
const LIST_GAP = 6;
const MIN_KEYBOARD_ROWS = 2;
const INITIAL_LAYOUT = {
  isKeyboardOpen: false,
  placement: "above-card" as SuggestionPlacement,
  maxVisibleRows: 3,
  liftPx: 0,
};

export function useKeyboardSafeLayout({
  dockRef,
  shellRef,
  anchors,
  insets,
  isPhone,
  dockOpen = true,
  reportLift = true,
}: KeyboardSafeLayoutOptions) {
  const [layout, setLayout] = useState(INITIAL_LAYOUT);

  useLayoutEffect(() => {
    const shell = shellRef.current;
    if (!shell) return;

    const viewport = window.visualViewport;
    const dock = dockOpen ? dockRef.current : null;
    let frame: number | null = null;
    const write = (name: string, value: string) => {
      if (shell.style.getPropertyValue(name) !== value) {
        shell.style.setProperty(name, value);
      }
    };

    const measure = () => {
      frame = null;
      const { innerWidth, innerHeight } = window;
      const height = viewport?.height ?? innerHeight;
      const top = viewport?.offsetTop ?? 0;
      const keyboard = innerHeight - height > 120 && isTextInputFocused() === true;
      const keyboardInset = keyboard ? Math.max(0, innerHeight - top - height) : 0;
      const phone = isPhone ?? (innerWidth < 768 || (innerWidth > innerHeight && innerHeight < 560));
      const minRows = phone || keyboard ? 2 : 3;
      const maxRows = phone ? 4 : 6;

      write("--fk-kb-inset", `${keyboardInset}px`);
      write("--fk-vv-top", `${top}px`);
      write("--fk-vv-height", `${height}px`);
      write("--fk-hud-bottom-now", keyboard ? "var(--fk-hud-compact-bottom)" : "var(--fk-hud-bottom)");

      let liftPx = 0;
      let placement: SuggestionPlacement = "above-card";
      let maxVisibleRows = minRows;
      if (dock && anchors) {
        const dockTop = dock.getBoundingClientRect().top;
        const guardY = anchors.y230 + top;
        const listBottom = dockTop - LIST_GAP;
        const listTopAtMinimum = listBottom - (MIN_KEYBOARD_ROWS * ROW_HEIGHT + LIST_PADDING);
        if (keyboard && listTopAtMinimum < guardY) {
          const compactBottom =
            (insets ?? readStageLayoutInsets(shell, innerWidth, innerHeight)).hudCompactBottom;
          const maxLift = Math.max(0, anchors.y178 - compactBottom - 4);
          liftPx = Math.min(guardY - listTopAtMinimum, maxLift);
          if (liftPx < 12) liftPx = 0;
          if (guardY - liftPx - listTopAtMinimum > 32) placement = "above-input";
        }

        const rows = Math.floor((listBottom - (guardY - liftPx) - LIST_PADDING) / ROW_HEIGHT);
        maxVisibleRows = placement === "above-input"
          ? MIN_KEYBOARD_ROWS
          : Math.max(minRows, Math.min(maxRows, rows));
      }

      write("--fk-stage-lift", `${liftPx}px`);
      // The CSS transform updates every frame. Only the debug readout needs a
      // React update when the lift changes independently of the row budget.
      const reportedLift = reportLift ? liftPx : 0;
      setLayout((previous) =>
        previous.isKeyboardOpen === keyboard &&
        previous.placement === placement &&
        previous.maxVisibleRows === maxVisibleRows &&
        previous.liftPx === reportedLift
          ? previous
          : { isKeyboardOpen: keyboard, placement, maxVisibleRows, liftPx: reportedLift }
      );
    };

    const schedule = () => {
      if (frame === null) frame = window.requestAnimationFrame(measure);
    };
    const resizeObserver = dock && typeof ResizeObserver !== "undefined"
      ? new ResizeObserver(schedule)
      : null;
    if (dock) resizeObserver?.observe(dock);
    window.addEventListener("resize", schedule);
    viewport?.addEventListener("resize", schedule);
    viewport?.addEventListener("scroll", schedule);
    document.addEventListener("focusin", schedule);
    document.addEventListener("focusout", schedule);
    schedule();

    return () => {
      if (frame !== null) window.cancelAnimationFrame(frame);
      resizeObserver?.disconnect();
      window.removeEventListener("resize", schedule);
      viewport?.removeEventListener("resize", schedule);
      viewport?.removeEventListener("scroll", schedule);
      document.removeEventListener("focusin", schedule);
      document.removeEventListener("focusout", schedule);
    };
  }, [dockRef, shellRef, anchors, insets, isPhone, dockOpen, reportLift]);

  return layout;
}
