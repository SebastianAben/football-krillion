"use client";

import { useLayoutEffect, useState, type ReactNode, type RefObject } from "react";
import { prefersSoftKeyboard } from "@/engine/stage/fitStage";

interface MatchDockProps {
  readonly dockRef: RefObject<HTMLDivElement | null>;
  readonly shellRef: RefObject<HTMLElement | null>;
  readonly shotSinkRef: RefObject<HTMLDivElement | null>;
  readonly collapsed: boolean;
  readonly awaitingImpact: boolean;
  readonly menuOpen: boolean;
  readonly compact: boolean;
  readonly firstPrompt: boolean;
  readonly prompt: ReactNode;
  readonly suggestions: ReactNode;
  readonly controls: ReactNode;
}

export function MatchDock({
  dockRef,
  shellRef,
  shotSinkRef,
  collapsed,
  awaitingImpact,
  menuOpen,
  compact,
  firstPrompt,
  prompt,
  suggestions,
  controls,
}: MatchDockProps) {
  const [lastCompact, setLastCompact] = useState(compact);
  if (!collapsed && compact !== lastCompact) setLastCompact(compact);

  useLayoutEffect(() => {
    const dock = dockRef.current;
    if (!dock) return;
    if (collapsed) {
      dock.style.setProperty("--fk-dock-kb-inset",
        shellRef.current?.style.getPropertyValue("--fk-kb-inset") || "0px");
    } else {
      dock.style.removeProperty("--fk-dock-kb-inset");
    }
  }, [dockRef, shellRef, collapsed]);

  useLayoutEffect(() => {
    const dock = dockRef.current;
    if (!dock) return;
    if (awaitingImpact && !menuOpen) {
      if (prefersSoftKeyboard()) {
        if (dock.contains(document.activeElement)) {
          (document.activeElement as HTMLElement).blur();
          window.scrollTo({ top: 0, behavior: "instant" });
        }
      } else {
        shotSinkRef.current?.focus({ preventScroll: true });
      }
    }

    // Move focus out before making the collapsed controls inaccessible.
    dock.toggleAttribute("inert", collapsed || menuOpen);
    if (collapsed || menuOpen) dock.setAttribute("aria-hidden", "true");
    else dock.removeAttribute("aria-hidden");
  }, [dockRef, shotSinkRef, collapsed, awaitingImpact, menuOpen]);

  return (
    <div
      ref={dockRef}
      data-testid="match-dock"
      data-state={collapsed ? "collapsed" : "open"}
      data-first-prompt={firstPrompt}
      className={`match-dock${(collapsed ? lastCompact : compact) ? " match-dock--typing-compact" : ""}`}
    >
      <div className="match-dock__motion">
        {collapsed || menuOpen ? null : suggestions}
        <div className="match-dock__surface notch-panel">
          {prompt}
          <div className="match-dock__controls">{controls}</div>
        </div>
      </div>
    </div>
  );
}
