"use client";

import { useEffect, useState, type ReactNode } from "react";

export function useExitPresence<T>(value: T | null, exitMs: number): T | null {
  const [retained, setRetained] = useState(value);
  if (value !== null && value !== retained) setRetained(value);

  useEffect(() => {
    if (value !== null || retained === null) return;
    const timeout = window.setTimeout(() => setRetained(null), exitMs);
    return () => window.clearTimeout(timeout);
  }, [value, retained, exitMs]);

  return value ?? retained;
}

export function FloatingPanel({
  placement,
  visible = true,
  children,
}: {
  readonly placement: "lobby" | "summary";
  readonly visible?: boolean;
  readonly children: ReactNode;
}) {
  return (
    <section
      aria-label={placement === "lobby" ? "Match lobby" : "Match summary"}
      aria-hidden={!visible || undefined}
      inert={!visible}
      data-state={visible ? "open" : "collapsed"}
      className={`floating-panel floating-panel--${placement}`}
    >
      <div className="floating-panel__surface notch-panel">{children}</div>
    </section>
  );
}
