"use client";

import { Lightbulb } from "lucide-react";
import { KrillIcon } from "@/components/shell/KrillIcon";

export interface HintButtonProps {
  readonly state: "available" | "loading";
  readonly onRequest: () => void;
}

/**
 * Casual-only SSR Hint button. Visibility (Casual mode + match_hint skin +
 * hintMetadataAvailable + not used + answering_typing) is gated upstream by useMatchFlow.
 */
export function HintButton({ state, onRequest }: HintButtonProps) {
  const isLoading = state === "loading";

  return (
    <button
      type="button"
      disabled={isLoading}
      // Keeps the cursor in the answer box, and the phone keyboard open.
      onMouseDown={(event) => event.preventDefault()}
      onClick={onRequest}
      data-testid="hint-button"
      className="tactile-press notch-chip relative inline-flex h-7 items-center gap-1 border border-line-strong bg-raised px-2.5 text-xs font-semibold text-fg hover:bg-overlay disabled:cursor-wait disabled:opacity-80 before:absolute before:-inset-y-2 before:-inset-x-1.5 before:content-['']"
    >
      {isLoading ? (
        <KrillIcon className="h-3.5 w-3.5 animate-spin" />
      ) : (
        <Lightbulb
          className="h-3.5 w-3.5 text-gold"
          aria-hidden="true"
        />
      )}
      <span>Hint</span>
    </button>
  );
}
