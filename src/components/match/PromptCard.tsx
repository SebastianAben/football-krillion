"use client";

import { Check, X } from "lucide-react";
import type { ReactNode, Ref } from "react";
import type { TriviaPromptPublic } from "@/contracts/trivia";
import { normalizeFootballText } from "@/engine/match/normalize";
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
  readonly chrome?: "panel" | "embedded";
  readonly compact?: boolean;
  readonly cardRef?: Ref<HTMLDivElement>;
}

const YEAR_WINDOW = /\b(\d{4}(?:[-–—]\d{2}\b)?)(?:\s*[-–—]\s*|\s+(?:to|through|and)\s+(?:EURO\s+)?)(\d{4}(?:[-–—]\d{2}\b)?)\b/gi;
const ELIGIBILITY_CLAUSE = /(?:,\s*|\s+)(?=(?:including|excluding|except|with(?:out)?|only)\b)/i;
const ELIGIBILITY_WORD = /\b(?:competitive|qualifying|includ\w*|exclud\w*|except|only|counts?|must|without|with)\b/i;
const MATCH_DATE = /,\s+\d{1,2}(?:[-–]\d{1,2})?\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{4})(?:\s+\([^)]*\))?\.?$/i;
const EDITION_SCHEDULE = /^(?:the |euro )?\d{4}(?: and \d{4})?(?: editions?)? (?:was|were) played in \d{4}(?: and \d{4})?$/;

function getYearWindows(text: string): string[] {
  return Array.from(text.matchAll(YEAR_WINDOW), ([, start, end]) =>
    normalizeFootballText(`${start} to ${end}`)
  );
}

function getDistinctRuleNote(promptText: string, eraConstraint: string): string | null {
  const note = eraConstraint.trim();
  if (!note || note === "SYNTHETIC_FIXTURE") {
    return null;
  }

  const prompt = normalizeFootballText(promptText);
  const promptWindows = new Set(getYearWindows(promptText));
  const isStatedInPrompt = (text: string) =>
    ` ${prompt} `.includes(` ${normalizeFootballText(text)} `);

  const rules: string[] = [];
  for (const sentence of note.split(/(?<=[.!?;])\s+/)) {
    if (isStatedInPrompt(sentence) || EDITION_SCHEDULE.test(normalizeFootballText(sentence))) {
      continue;
    }

    const [scope = "", ...clauses] = sentence.split(ELIGIBILITY_CLAUSE);
    const windows = getYearWindows(scope);
    const matchYear = scope.match(MATCH_DATE)?.[1];
    const repeatsWindow = windows.length > 0 &&
      windows.every((window) => promptWindows.has(window));
    // Match dates and scores add no eligibility criteria when the prompt
    // already identifies the specific final or round.
    const repeatsMatch = matchYear !== undefined && isStatedInPrompt(matchYear) &&
      /\b(?:final|last 16|round of 16)\b/i.test(promptText);

    // Cutoff notes can restate the question's time window before adding rules.
    // Keep sentences with new windows or eligibility criteria in the scope text.
    if ((!repeatsWindow && !repeatsMatch) || ELIGIBILITY_WORD.test(scope)) {
      rules.push(sentence);
      continue;
    }

    const extraClauses = clauses.filter((clause) => {
      const normalized = normalizeFootballText(clause);
      if (normalized === "including all co hosts" && /\bco hosted\b/.test(prompt)) {
        return false;
      }
      return !isStatedInPrompt(clause);
    });
    const extraRule = extraClauses.join(" ");
    if (extraRule) {
      rules.push(extraRule.charAt(0).toUpperCase() + extraRule.slice(1));
    }
  }

  return rules.join(" ") || null;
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
  chrome = "panel",
  compact = false,
}: PromptCardProps) {
  const categoryLabel = PROMPT_CATEGORY_LABELS[prompt.category];
  const ruleNote = getDistinctRuleNote(prompt.promptText, prompt.eraConstraint ?? "");
  const isLongPrompt = prompt.promptText.length > 96;

  return (
    <div
      ref={cardRef}
      data-testid="prompt-card"
      className={`relative flex min-h-0 flex-col ${
        chrome === "panel" ? "notch-panel overflow-hidden border border-line bg-surface" : ""
      }`}
    >
      <div
        ref={headingRef}
        tabIndex={-1}
        className={`prompt-card__content flex min-h-0 flex-col gap-1.5 overflow-y-auto overscroll-contain px-2.5 focus:outline-none lg:px-3 ${
          compact ? "pt-2 pb-1.5" : "pt-2.5 pb-2 lg:pt-3"
        }`}
      >
        <h2 className="sr-only">
          Prompt {promptIndex + 1} of {totalPrompts}
        </h2>

        {/* Meta Row: Category + desktop Prompt N/7 | Right: Hint / Extra time / Timer or Verdict */}
        <div className={`prompt-card__meta flex shrink-0 flex-wrap items-center justify-between gap-x-2 ${compact ? "min-h-6" : "min-h-8"}`}>
          <div className={`prompt-card__category ${compact ? "hidden" : "flex items-center gap-2"}`}>
            <span className="notch-chip inline-flex border border-line-strong bg-raised px-2 py-0.5 font-display text-display-1 text-fg-secondary uppercase">
              {categoryLabel}
            </span>
            <span className="tabular hidden text-xs font-semibold text-fg-muted lg:inline">
              Prompt {promptIndex + 1}/{totalPrompts}
            </span>
          </div>

          <div className="ml-auto flex items-center gap-2">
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

        {ruleNote ? (
          <div className="flex items-baseline gap-2 rounded-[2px] border border-line border-l-[3px] border-l-gold bg-raised px-2 py-0.5 text-sm font-semibold text-fg">
            <span className="shrink-0 whitespace-nowrap text-fg-secondary">Rules</span>
            <span>{ruleNote}</span>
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
