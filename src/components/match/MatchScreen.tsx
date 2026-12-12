"use client";

import { useEffect, useId, useRef } from "react";
import { MATCH_CONFIG, type GameMode } from "@/contracts/game";
import type { DailyEntry } from "@/contracts/repositories";
import type { SkinDefinition } from "@/contracts/skins";
import { AnswerCombobox } from "./AnswerCombobox";
import { CountdownBar } from "./CountdownBar";
import { CountdownNumeral } from "./CountdownNumeral";
import { FullTimeCard, type FullTimeDailyStreak } from "./FullTimeCard";
import { HintButton } from "./HintButton";
import { MatchAnnouncer } from "./MatchAnnouncer";
import type { DailyStreakDisplay } from "./ModeCard";
import { PlayLobby } from "./PlayLobby";
import { PreviewRing } from "./PreviewRing";
import { PromptCard, type PromptPhase } from "./PromptCard";
import { ReportMissingAnswerSheet } from "./ReportMissingAnswerSheet";
import { RevealPanel } from "./RevealPanel";
import { ShareSheet } from "./ShareSheet";
import type { MatchFlowController } from "./useMatchFlow";
import { useVisualViewportRows } from "./useVisualViewportRows";

export interface MatchScreenProps {
  readonly flow: MatchFlowController;
  readonly selectedMode: GameMode;
  readonly onSelectMode: (mode: GameMode) => void;
  readonly equippedSkin: SkinDefinition | null;
  readonly krillCoins?: number;
  readonly dailyDateUtc?: string;
  readonly dailyNumber?: number;
  readonly dailyResetAtIso: string;
  readonly dailyMsUntilReset?: number | null;
  readonly dailyCompletedEntry?: DailyEntry | null;
  readonly dailyStreak?: DailyStreakDisplay;
  readonly dailySummaryStreak?: FullTimeDailyStreak | null;
  readonly dailyNotice?: string | null;
  readonly onPlayCasualFromDaily?: () => void;
  readonly onShareDailyResult?: () => void;
  readonly reducedMotion: boolean;
  readonly hudHeightPx: number;
  readonly isPracticeBuild?: boolean;
  readonly onToast: (message: string) => void;
}

const INTERACTIVE_FOCUS_SELECTOR = [
  "input", "textarea", "select", "button", "a[href]", "summary",
  '[contenteditable]:not([contenteditable="false"])',
  '[role="button"]', '[role="link"]', '[role="checkbox"]', '[role="radio"]',
  '[role="switch"]', '[role="tab"]', '[role="menuitem"]', '[role="option"]',
  '[role="slider"]', '[role="spinbutton"]', '[role="textbox"]', '[role="combobox"]',
].join(", ");

function isCoarsePointerDevice(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(pointer: coarse)").matches;
}

export function MatchScreen({
  flow,
  selectedMode,
  onSelectMode,
  equippedSkin,
  krillCoins,
  dailyDateUtc,
  dailyNumber,
  dailyResetAtIso,
  dailyMsUntilReset,
  dailyCompletedEntry,
  dailyStreak,
  dailySummaryStreak,
  dailyNotice,
  onPlayCasualFromDaily,
  onShareDailyResult,
  reducedMotion,
  hudHeightPx,
  isPracticeBuild,
  onToast,
}: MatchScreenProps) {
  const timerDescId = useId();
  const promptCardRef = useRef<HTMLDivElement | null>(null);
  const promptHeadingRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const nextBtnRef = useRef<HTMLButtonElement | null>(null);
  const fullTimeHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const selectedModeCardRef = useRef<HTMLButtonElement | null>(null);
  const prevBeatRef = useRef(flow.ui.beat);
  const enterPressedDuringLockRef = useRef(false);

  const viewportRows = useVisualViewportRows(promptCardRef, hudHeightPx);

  // Focus management per docs/pb02-match-ui-spec.md §2.6
  useEffect(() => {
    const prevBeat = prevBeatRef.current;
    const nextBeat = flow.ui.beat;
    prevBeatRef.current = nextBeat;

    const coarse = isCoarsePointerDevice();

    if (nextBeat === "preview" && prevBeat !== "preview") {
      promptHeadingRef.current?.focus({ preventScroll: true });
    } else if (nextBeat === "answering_typing" && prevBeat === "preview") {
      if (!coarse) {
        inputRef.current?.focus({ preventScroll: true });
      }
    } else if (
      (nextBeat === "answering_submitting" ||
        nextBeat === "reveal_awaiting_impact") &&
      (prevBeat === "answering_typing" || prevBeat === "answering_submitting")
    ) {
      if (coarse && document.activeElement === inputRef.current) {
        inputRef.current?.blur();
        window.scrollTo({ top: 0, behavior: "instant" });
      }
    } else if (
      nextBeat === "reveal_playing" &&
      prevBeat === "reveal_awaiting_impact"
    ) {
      nextBtnRef.current?.focus({ preventScroll: true });
    } else if (nextBeat === "summary" && prevBeat !== "summary") {
      fullTimeHeadingRef.current?.focus({ preventScroll: true });
    } else if (nextBeat === "lobby" && prevBeat === "summary") {
      selectedModeCardRef.current?.focus({ preventScroll: true });
    }
  }, [flow.ui.beat, flow.ui.promptIndex]);

  // Desktop "type-to-answer" & fresh-keydown Enter-bleed guard
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (flow.ui.menuOpen) {
        return;
      }

      // Desktop type-to-answer when answering_typing and focus is elsewhere
      if (
        flow.ui.beat === "answering_typing" &&
        !isCoarsePointerDevice() &&
        !event.defaultPrevented &&
        !event.isComposing &&
        !document.activeElement?.closest(INTERACTIVE_FOCUS_SELECTOR) &&
        event.key.length === 1 &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey
      ) {
        event.preventDefault();
        inputRef.current?.focus({ preventScroll: true });
        flow.setInputValue(flow.inputValue + event.key);
        return;
      }

      if (
        event.key === "Enter" &&
        (flow.ui.beat === "answering_typing" ||
          flow.ui.beat === "answering_submitting")
      ) {
        enterPressedDuringLockRef.current = true;
        return;
      }

      // Fresh keydown skip while reveal panel's Next button has focus
      if (
        (event.key === "Enter" || event.key === " ") &&
        !event.repeat &&
        !enterPressedDuringLockRef.current &&
        (flow.ui.beat === "reveal_playing" ||
          flow.ui.beat === "reveal_holding") &&
        document.activeElement === nextBtnRef.current
      ) {
        event.preventDefault();
        flow.advancePrompt(true);
      }
    };

    const handleKeyUp = (event: KeyboardEvent) => {
      if (event.key === "Enter") {
        enterPressedDuringLockRef.current = false;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, [flow]);

  const { engine, ui, currentPrompt } = flow;

  const showPracticeBuildNotice =
    isPracticeBuild ??
    (engine.prompts.length > 0 &&
      engine.prompts.some((p) => Boolean(p.isSyntheticFixture)));

  const promptPhase: PromptPhase =
    ui.beat === "preview"
      ? "preview"
      : ui.beat === "answering_typing" || ui.beat === "answering_submitting"
        ? "answering"
        : "reveal";

  const showRevealPanel =
    (ui.beat === "reveal_playing" || ui.beat === "reveal_holding") &&
    engine.lastResult !== null;

  const activeHintForPrompt =
    currentPrompt && engine.activeHint?.promptId === currentPrompt.id
      ? engine.activeHint.hintText
      : null;

  const revealHold =
    ui.beat === "reveal_holding"
      ? {
          startedAtPerfMs: ui.holdStartedAtPerfMs,
          durationMs: ui.holdDurationMs,
          remainingMs: ui.holdRemainingMs,
          paused: ui.holdPaused,
        }
      : null;

  return (
    <div className="flex flex-col gap-3">
      <MatchAnnouncer message={flow.announcement} />

      {/* 1. Lobby */}
      {ui.beat === "lobby" || ui.beat === "starting" ? (
        <PlayLobby
          selectedMode={selectedMode}
          onSelectMode={onSelectMode}
          equippedSkin={equippedSkin}
          krillCoins={krillCoins}
          dailyDateUtc={dailyDateUtc}
          dailyNumber={dailyNumber}
          dailyResetAtIso={dailyResetAtIso}
          dailyMsUntilReset={dailyMsUntilReset}
          dailyCompletedEntry={dailyCompletedEntry}
          dailyStreak={dailyStreak}
          dailyNotice={dailyNotice}
          isStarting={ui.beat === "starting"}
          onKickOff={() => void flow.startMatch()}
          onPlayCasualFromDaily={onPlayCasualFromDaily}
          onShareDailyResult={onShareDailyResult}
          isPracticeBuild={showPracticeBuildNotice}
          selectedModeCardRef={selectedModeCardRef}
        />
      ) : null}

      {/* 2. Active Match Column */}
      {flow.isInMatch && currentPrompt ? (
        <div className="relative flex flex-col gap-2">
          <PromptCard
            prompt={currentPrompt}
            promptIndex={engine.currentPromptIndex}
            totalPrompts={engine.totalPrompts}
            phase={promptPhase}
            hintText={activeHintForPrompt}
            verdict={ui.verdictOutcome}
            extraTimeSeconds={flow.extraTimeSeconds}
            headingRef={promptHeadingRef}
            cardRef={promptCardRef}
            hintSlot={
              ui.verdictOutcome === "timeout" && promptPhase === "answering" ? (
                <span className="text-sm font-semibold text-danger">
                  Time&apos;s up
                </span>
              ) : flow.hintVisible ? (
                <HintButton
                  state={ui.hintLoading ? "loading" : "available"}
                  onRequest={() => void flow.requestHint()}
                />
              ) : null
            }
            timerSlot={
              promptPhase === "preview" ? (
                <PreviewRing
                  endsAtPerfMs={flow.previewDeadlinePerfMs}
                  durationMs={MATCH_CONFIG.previewDurationMs}
                />
              ) : promptPhase === "answering" ? (
                <CountdownNumeral
                  deadlinePerfMs={flow.answerDeadlinePerfMs}
                  frozenMsLeft={flow.frozenMsLeft}
                  reducedMotion={reducedMotion}
                  describedById={timerDescId}
                />
              ) : null
            }
            bar={
              <CountdownBar
                deadlinePerfMs={
                  promptPhase === "answering" ? flow.answerDeadlinePerfMs : null
                }
                totalMs={engine.answerDurationMs}
                frozenMsLeft={
                  promptPhase === "answering" ? flow.frozenMsLeft : 0
                }
                empty={promptPhase === "preview"}
              />
            }
          />

          {/* In-place swap: AnswerCombobox -> RevealPanel (at impact) */}
          {showRevealPanel && engine.lastResult ? (
            <RevealPanel
              result={engine.lastResult}
              rawInput={flow.rawInputs[engine.currentPromptIndex] ?? ""}
              skinBonusActive={engine.skinBonusActive}
              isLastPrompt={engine.currentPromptIndex >= engine.totalPrompts - 1}
              reducedMotion={reducedMotion}
              hold={revealHold}
              onNext={() => flow.advancePrompt(true)}
              nextRef={nextBtnRef}
            />
          ) : (
            <AnswerCombobox
              substate={flow.answerSubstate}
              value={flow.inputValue}
              onChange={flow.setInputValue}
              suggestions={flow.suggestions}
              placement={viewportRows.placement}
              maxVisibleRows={viewportRows.maxVisibleRows}
              onSubmitSuggestion={flow.submitSuggestion}
              onSubmitRaw={flow.submitRawAnswer}
              inputRef={inputRef}
              describedById={promptPhase === "answering" ? timerDescId : undefined}
              checkingSlow={flow.checkingSlow}
              submitError={ui.submitError}
              submitFailedFinal={ui.submitFailedFinal}
              onRetrySubmit={flow.retrySubmit}
              promptKey={`${engine.matchId ?? "m"}-${engine.currentPromptIndex}`}
            />
          )}
        </div>
      ) : null}

      {/* 3. Full Time Summary */}
      {ui.beat === "summary" && engine.summary ? (
        <FullTimeCard
          summary={engine.summary}
          prompts={engine.prompts}
          rawInputs={flow.rawInputs}
          reducedMotion={reducedMotion}
          rareExamples={flow.rareExamples}
          dailyStreak={dailySummaryStreak}
          onShare={() => void flow.shareResult()}
          onPlayAgain={flow.playAgainFromSummary}
          onSwitchMode={flow.switchModeFromSummary}
          onReport={flow.openReportSheet}
          headingRef={fullTimeHeadingRef}
        />
      ) : null}

      {/* Fallback Share Sheet */}
      <ShareSheet
        open={flow.shareFallbackOpen}
        text={flow.shareText}
        onClose={flow.closeShareFallback}
        onCopied={() => onToast("Result copied")}
      />

      {/* Report Missing Answer Sheet */}
      <ReportMissingAnswerSheet
        open={flow.reportSheetOpen}
        prompts={engine.prompts}
        initialPromptIndex={flow.reportPromptIndex}
        onSubmit={flow.submitMissingAnswerReport}
        onClose={flow.closeReportSheet}
      />
    </div>
  );
}
