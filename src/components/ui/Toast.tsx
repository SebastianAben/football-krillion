"use client";

import { useEffect, useRef } from "react";
import { MATCH_UI_TIMING } from "@/components/match/timing";

export interface ToastMessage {
  readonly id: number;
  readonly text: string;
}

export interface ToastProps {
  readonly toast: ToastMessage | null;
  readonly isInMatch: boolean;
  readonly onDismiss: () => void;
}

export function Toast({ toast, isInMatch, onDismiss }: ToastProps) {
  const remainingRef = useRef<number>(MATCH_UI_TIMING.toastMs);
  const startedAtRef = useRef<number>(0);

  useEffect(() => {
    if (!toast) {
      return;
    }

    remainingRef.current = MATCH_UI_TIMING.toastMs;
    let timerId: number | null = null;

    const startTimer = () => {
      startedAtRef.current = performance.now();
      timerId = window.setTimeout(onDismiss, remainingRef.current);
    };

    const handleVisibility = () => {
      if (document.hidden) {
        if (timerId !== null) {
          window.clearTimeout(timerId);
          timerId = null;
        }
        const elapsed = performance.now() - startedAtRef.current;
        remainingRef.current = Math.max(0, remainingRef.current - elapsed);
      } else if (timerId === null) {
        startTimer();
      }
    };

    if (!document.hidden) {
      startTimer();
    }
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      if (timerId !== null) {
        window.clearTimeout(timerId);
      }
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [toast, onDismiss]);

  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className={`pointer-events-none fixed inset-x-0 z-[var(--z-toast)] flex justify-center px-4 transition-all duration-[220ms] ease-[var(--ease-out)] ${
        toast
          ? "translate-y-0 opacity-100"
          : "translate-y-2 opacity-0"
      }`}
      style={isInMatch ? {
        top: "calc(var(--fk-hud-bottom-now) + 8px)",
        transform: "translateY(var(--fk-vv-top))",
      } : { bottom: "calc(76px + env(safe-area-inset-bottom))" }}
    >
      {toast ? (
        <div className="notch-chip border border-line-strong bg-overlay px-4 py-2 text-sm font-semibold text-fg">
          {toast.text}
        </div>
      ) : null}
    </div>
  );
}
