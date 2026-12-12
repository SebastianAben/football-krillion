"use client";

import { Check } from "lucide-react";

export interface LockInButtonProps {
  readonly state: "disabled" | "ready" | "locked";
  readonly onPress: () => void;
}

export function LockInButton({ state, onPress }: LockInButtonProps) {
  if (state === "locked") {
    return (
      <button
        type="button"
        disabled
        aria-disabled="true"
        data-testid="lock-in-button"
        className="inline-flex h-[52px] shrink-0 cursor-default items-center justify-center gap-1.5 rounded-control border border-line-strong bg-raised px-4 text-base font-semibold text-fg lg:h-12"
      >
        <Check className="h-4 w-4 text-emerald" aria-hidden="true" />
        <span>Locked in</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      disabled={state === "disabled"}
      aria-disabled={state === "disabled"}
      onClick={onPress}
      data-sfx="none"
      data-testid="lock-in-button"
      className="btn btn-primary h-[52px] shrink-0 lg:h-12"
    >
      <span className="btn-face px-4 text-base">Lock in</span>
    </button>
  );
}
