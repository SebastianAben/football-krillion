"use client";

import { Check, X } from "lucide-react";
import type { ReactNode, Ref } from "react";
import type { TriviaPromptPublic } from "@/contracts/trivia";
import { tintedChipBackground } from "@/ui/tokens";
import { PROMPT_CATEGORY_LABELS } from "./useMatchFlow";

export type PromptPhase = "preview" | "answering" | "reveal";

export interface PromptCardProps {
  readonly prompt: TriviaPromptPublic;
  readonly promptIndex: number;
  readonly totalPrompts: number;
  readonly phase: PromptPhase;
  readonly hintText: string | null;
  readonly verdict: "correct" | "wrong" | "timeout" | null;
  readonly extraTimeSeconds?: number;
  readonly timerSlot: ReactNode;
  readonly hintSlot: ReactNode | null;
  readonly bar: ReactNode;
  readonly headingRef: Ref<HTMLDivElement>;
  readonly cardRef?: Ref<HTMLDivElement>;
}

export function PromptCard({
  prompt,
  promptIndex,
  totalPrompts,
  phase,
  hintText,
  verdict,
  extraTimeSeconds = 0,
  timerSlot,
  hintSlot,
  bar,
  headingRef,
  cardRef,
}: PromptCardProps) {
  const categoryLabel = PROMPT_CATEGORY_LABELS[prompt.category];
  const hasEraConstraint =
    typeof prompt.eraConstraint === "string" &&
    prompt.eraConstraint.trim().length > 0;
  const isLongPrompt = prompt.promptText.length > 96;

  return (
    <div
      ref={cardRef}
      data-testid="prompt-card"
      className="notch-panel relative flex flex-col overflow-hidden border border-line bg-surface"
    >
      <div
        ref={headingRef}
        tabIndex={-1}
        className="flex flex-col gap-1.5 px-2.5 pt-2.5 pb-2 focus:outline-none lg:px-3 lg:pt-3"
      >
        <h2 className="sr-only">
          Prompt {promptIndex + 1} of {totalPrompts}
        </h2>

        {/* Meta Row: Category + desktop Prompt N/7 | Right: Hint / Extra time / Timer or Verdict */}
        <div className="flex min-h-8 items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="notch-chip inline-flex border border-line-strong bg-raised px-2 py-0.5 font-display text-display-1 text-fg-secondary uppercase">
              {categoryLabel}
            </span>
            <span className="tabular hidden text-xs font-semibold text-fg-muted lg:inline">
              Prompt {promptIndex + 1}/{totalPrompts}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {phase === "reveal" && verdict !== null ? (
              <span
                className={`inline-flex items-center gap-1 text-sm font-semibold ${
                  verdict === "correct" ? "text-emerald" : "text-danger"
                }`}
              >
                {verdict === "correct" ? (
                  <>
                    <Check className="h-4 w-4" aria-hidden="true" />
                    <span>Goal</span>
                  </>
                ) : (
                  <>
                    <X className="h-4 w-4" aria-hidden="true" />
                    <span>No goal</span>
                  </>
                )}
              </span>
            ) : (
              <>
                {hintSlot}
                {phase === "answering" && extraTimeSeconds > 0 ? (
                  <span
                    data-testid="extra-time-chip"
                    className="notch-chip tabular border px-1.5 py-0.5 text-xs font-semibold"
                    style={{
                      color: "var(--fk-emerald)",
                      borderColor: "var(--fk-emerald)",
                      backgroundColor: tintedChipBackground("var(--fk-emerald)"),
                    }}
                  >
                    +{extraTimeSeconds}s skin bonus
                  </span>
                ) : null}
                {timerSlot}
              </>
            )}
          </div>
        </div>

        {/* Prompt Text (never truncated) */}
        <p
          className={`font-semibold text-fg [text-wrap:balance] ${
            isLongPrompt
              ? "text-base leading-6 lg:text-lg lg:leading-7"
              : "text-lg leading-[26px] lg:text-xl lg:leading-7"
          }`}
        >
          {prompt.promptText}
        </p>

        {/* Era Badge (only if eraConstraint is non-null and non-empty) */}
        {hasEraConstraint ? (
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            <span
              data-testid="era-badge"
              className="inline-flex items-center gap-1 rounded-[2px] border border-line bg-raised px-2 py-0.5 text-sm font-semibold text-fg"
              style={{ borderLeftWidth: "3px", borderLeftColor: "var(--fk-gold)" }}
            >
              <span className="text-fg-secondary">Era ·</span>
              <span>{prompt.eraConstraint}</span>
            </span>
          </div>
        ) : null}

        {/* Active Casual Hint Badge */}
        {hintText ? (
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            <span
              data-testid="active-hint-badge"
              className="inline-flex items-center gap-1.5 rounded-[2px] border px-2 py-0.5 text-sm font-semibold text-fg"
              style={{
                borderColor: "var(--fk-emerald)",
                backgroundColor: tintedChipBackground("var(--fk-emerald)"),
              }}
            >
              <span>Hint · {hintText}</span>
              {prompt.isSyntheticFixture ? (
                <span className="notch-chip border border-line-strong bg-raised px-1 text-[10px] font-semibold text-fg-secondary uppercase">
                  Sample
                </span>
              ) : null}
            </span>
          </div>
        ) : null}
      </div>

      {/* Bottom Edge Countdown Bar */}
      {bar}
    </div>
  );
}
