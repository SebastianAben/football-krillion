"use client";

import { useEffect, useState, type RefObject } from "react";

export type SuggestionPlacement = "above-card" | "above-input" | "below";

export interface VisualViewportRowsResult {
  readonly isKeyboardOpen: boolean;
  readonly placement: SuggestionPlacement;
  readonly maxVisibleRows: number;
}

const DESKTOP_BREAKPOINT = 1024;
const ROW_HEIGHT_PX = 44;

/**
 * Computes mobile suggestion sheet placement and visible row budget (2-4 rows)
 * from `window.visualViewport` resize/scroll without ever touching the stage fit.
 * See docs/pb02-match-ui-spec.md §1.7.
 */
export function useVisualViewportRows(
  promptCardRef: RefObject<HTMLElement | null>,
  hudHeightPx: number
): VisualViewportRowsResult {
  const [result, setResult] = useState<VisualViewportRowsResult>({
    isKeyboardOpen: false,
    placement: "below",
    maxVisibleRows: 6,
  });

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const compute = () => {
      const width = window.innerWidth;
      if (width >= DESKTOP_BREAKPOINT) {
        setResult((prev) =>
          prev.placement === "below" &&
          prev.maxVisibleRows === 6 &&
          !prev.isKeyboardOpen
            ? prev
            : { isKeyboardOpen: false, placement: "below", maxVisibleRows: 6 }
        );
        return;
      }

      const vv = window.visualViewport;
      const vvHeight = vv ? vv.height : window.innerHeight;
      const vvOffsetTop = vv ? vv.offsetTop : 0;
      const isKeyboardOpen = window.innerHeight - vvHeight > 120;

      const cardRect = promptCardRef.current?.getBoundingClientRect();
      const cardTopInVisualViewport = cardRect
        ? cardRect.top - vvOffsetTop
        : 220;

      const availableAboveCard = cardTopInVisualViewport - hudHeightPx - 8;
      const rawRows = Math.floor(availableAboveCard / ROW_HEIGHT_PX);

      const placement: SuggestionPlacement =
        rawRows >= 2 ? "above-card" : "above-input";
      const maxVisibleRows = Math.max(2, Math.min(4, rawRows >= 2 ? rawRows : 3));

      setResult((prev) =>
        prev.isKeyboardOpen === isKeyboardOpen &&
        prev.placement === placement &&
        prev.maxVisibleRows === maxVisibleRows
          ? prev
          : { isKeyboardOpen, placement, maxVisibleRows }
      );
    };

    compute();

    const vv = window.visualViewport;
    window.addEventListener("resize", compute);
    vv?.addEventListener("resize", compute);
    vv?.addEventListener("scroll", compute);

    return () => {
      window.removeEventListener("resize", compute);
      vv?.removeEventListener("resize", compute);
      vv?.removeEventListener("scroll", compute);
    };
  }, [promptCardRef, hudHeightPx]);

  return result;
}
