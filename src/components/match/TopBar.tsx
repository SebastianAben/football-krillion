"use client";

import type { ReactNode } from "react";
import { useExitPresence } from "./FloatingPanel";

export function TopBar({
  variant,
  compact,
  match,
  nav,
}: {
  readonly variant: "match" | "nav";
  readonly compact: boolean;
  readonly match: ReactNode;
  readonly nav: ReactNode;
}) {
  const matchActive = variant === "match";
  const matchPresent = useExitPresence(matchActive ? true : null, 160);
  const navPresent = useExitPresence(matchActive ? null : true, 160);

  return (
    <header className="top-bar" data-compact={compact}>
      <div className="top-bar__surface">
        {matchPresent ? (
          <div className="top-bar__content" data-active={matchActive} inert={!matchActive} aria-hidden={!matchActive || undefined}>
            {match}
          </div>
        ) : null}
        {navPresent ? (
          <div className="top-bar__content" data-active={!matchActive} inert={matchActive} aria-hidden={matchActive || undefined}>
            {nav}
          </div>
        ) : null}
      </div>
    </header>
  );
}
