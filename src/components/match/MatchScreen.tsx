"use client";

import { useEffect, useId, useRef, type ReactNode, type RefObject } from "react";
import { MATCH_CONFIG, type GameMode } from "@/contracts/game";
import type { DailyEntry } from "@/contracts/repositories";
import type { SkinDefinition } from "@/contracts/skins";
import { AnswerCombobox } from "./AnswerCombobox";
import { CountdownBar } from "./CountdownBar";
import { CountdownNumeral } from "./CountdownNumeral";
import { FullTimeCard, type FullTimeDailyStreak } from "./FullTimeCard";
import { FloatingPanel, useExitPresence } from "./FloatingPanel";
import { HintButton } from "./HintButton";
import { MatchAnnouncer } from "./MatchAnnouncer";
import { MatchDock } from "./MatchDock";
import type { DailyStreakDisplay } from "./ModeCard";
import { PlayLobby } from "./PlayLobby";
import { PreviewRing } from "./PreviewRing";
import { PromptCard, type PromptPhase } from "./PromptCard";
import { ReportMissingAnswerSheet } from "./ReportMissingAnswerSheet";
import { RevealPill } from "./RevealPill";
import { ShareSheet } from "./ShareSheet";
import type { MatchFlowController } from "./useMatchFlow";
import type { useKeyboardSafeLayout } from "./useKeyboardSafeLayout";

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
  readonly dailyNow?: () => number;
  readonly dailyClockOffsetMs?: number;
  readonly dailyCompletedEntry?: DailyEntry | null;
  readonly dailyInProgress?: boolean;
  readonly dailyStreak?: DailyStreakDisplay;
  readonly dailySummaryStreak?: FullTimeDailyStreak | null;
  readonly dailyNotice?: string | null;
  readonly onPlayCasualFromDaily?: () => void;
  readonly onShareDailyResult?: () => void;
  readonly reducedMotion: boolean;
  readonly shellRef?: RefObject<HTMLElement | null>;
  readonly dockRef?: RefObject<HTMLDivElement | null>;
  readonly viewportLayout?: ReturnType<typeof useKeyboardSafeLayout>;
  readonly lobbyStriker?: ReactNode;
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
  dailyNow,
  dailyClockOffsetMs,
  dailyCompletedEntry,
  dailyInProgress,
  dailyStreak,
  dailySummaryStreak,
  dailyNotice,
  onPlayCasualFromDaily,
  onShareDailyResult,
  reducedMotion,
  shellRef,
  dockRef,
  viewportLayout,
  lobbyStriker,
  isPracticeBuild,
  onToast,
}: MatchScreenProps) {
  const timerDescId = useId();
  const screenRef = useRef<HTMLDivElement | null>(null);
  const localDockRef = useRef<HTMLDivElement | null>(null);
  const shotSinkRef = useRef<HTMLDivElement | null>(null);
  const promptHeadingRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const nextBtnRef = useRef<HTMLButtonElement | null>(null);
  const fullTimeHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const selectedModeCardRef = useRef<HTMLButtonElement | null>(null);
  const prevBeatRef = useRef(flow.ui.beat);
  const flowRef = useRef(flow);

  const compact = viewportLayout?.isKeyboardOpen ?? false;

  useEffect(() => {
    flowRef.current = flow;
  }, [flow]);

  // Focus management per docs/pb02-match-ui-spec.md §2.6
  useEffect(() => {
    const prevBeat = prevBeatRef.current;
    const nextBeat = flow.ui.beat;
    if (flow.ui.menuOpen) return;
    prevBeatRef.current = nextBeat;
    const coarse = isCoarsePointerDevice();

    if (nextBeat === "preview" && prevBeat !== "preview") {
      promptHeadingRef.current?.focus({ preventScroll: true });
    } else if (nextBeat === "answering_typing" && prevBeat === "preview") {
      if (!coarse) {
        inputRef.current?.focus({ preventScroll: true });
      }
    } else if (
      (nextBeat === "reveal_playing" || nextBeat === "reveal_holding") &&
      prevBeat !== "reveal_playing" && prevBeat !== "reveal_holding"
    ) {
      nextBtnRef.current?.focus({ preventScroll: true });
    } else if (nextBeat === "summary" && prevBeat !== "summary") {
      fullTimeHeadingRef.current?.focus({ preventScroll: true });
    } else if (nextBeat === "lobby" && prevBeat !== "lobby" && prevBeat !== "starting") {
      selectedModeCardRef.current?.focus({ preventScroll: true });
    }
  }, [flow.ui.beat, flow.ui.promptIndex, flow.ui.menuOpen]);

  // Desktop "type-to-answer" & held-Enter guard
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const flow = flowRef.current;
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

      // Only a fresh press skips the result. A key still held down from Lock in repeats, and the
      // browser would otherwise press the focused Next button with it.
      if (
        (event.key === "Enter" || event.key === " ") &&
        (flow.ui.beat === "reveal_playing" ||
          flow.ui.beat === "reveal_holding") &&
        document.activeElement === nextBtnRef.current
      ) {
        event.preventDefault();
        if (!event.repeat) {
          flow.advancePrompt(true);
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const { engine, ui, currentPrompt } = flow;

  const showPracticeBuildNotice =
    isPracticeBuild ??
    (engine.prompts.length > 0 &&
      engine.prompts.some((p) => Boolean(p.isSyntheticFixture)));

  const promptPhase: PromptPhase = ui.beat === "preview" ? "preview" : "answering";
  const dockOpen = promptPhase === "preview" ||
    ui.beat === "answering_typing" || ui.beat === "answering_submitting";
  const summaryOpen = ui.beat === "summary" || (ui.beat === "starting" && ui.restarting);
  const lobbyOpen = !summaryOpen && (ui.beat === "lobby" || ui.beat === "starting");
  const lobbyPresent = useExitPresence(lobbyOpen ? true : null, 160);
  const visibleResult = ui.beat === "reveal_playing" || ui.beat === "reveal_holding"
    ? engine.lastResult
    : null;
  const pillResult = useExitPresence(visibleResult, 140);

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
    <div ref={screenRef}>
      <MatchAnnouncer message={flow.announcement} />

      {flow.isInMatch ? (
        <div id="fk-shot-sink" ref={shotSinkRef} tabIndex={-1} className="sr-only">
          Shot in progress
        </div>
      ) : null}

      {lobbyPresent ? (
        <FloatingPanel placement="lobby" visible={lobbyOpen}>
          {lobbyStriker}
          <PlayLobby
            selectedMode={selectedMode}
            onSelectMode={onSelectMode}
            equippedSkin={equippedSkin}
            krillCoins={krillCoins}
            dailyDateUtc={dailyDateUtc}
            dailyNumber={dailyNumber}
            dailyResetAtIso={dailyResetAtIso}
            dailyMsUntilReset={dailyMsUntilReset}
            dailyNow={dailyNow}
            dailyClockOffsetMs={dailyClockOffsetMs}
            dailyCompletedEntry={dailyCompletedEntry}
            dailyInProgress={dailyInProgress}
            dailyStreak={dailyStreak}
            dailyNotice={dailyNotice}
            isStarting={ui.beat === "starting"}
            onKickOff={() => void flow.startMatch()}
            onPlayCasualFromDaily={onPlayCasualFromDaily}
            onShareDailyResult={onShareDailyResult}
            isPracticeBuild={showPracticeBuildNotice}
            selectedModeCardRef={selectedModeCardRef}
          />
        </FloatingPanel>
      ) : null}

      {flow.isInMatch && currentPrompt ? (
        <AnswerCombobox
          promptKey={`${engine.matchId ?? "m"}-${engine.currentPromptIndex}`}
          substate={dockOpen ? flow.answerSubstate : "locked"}
          value={flow.inputValue}
          onChange={flow.setInputValue}
          suggestions={flow.suggestions}
          placement={viewportLayout?.placement ?? "above-card"}
          maxVisibleRows={viewportLayout?.maxVisibleRows ?? 3}
          onSubmitSuggestion={flow.submitSuggestion}
          onSubmitRaw={flow.submitRawAnswer}
          inputRef={inputRef}
          describedById={promptPhase === "answering" ? timerDescId : undefined}
          checkingSlow={flow.checkingSlow}
          submitError={ui.submitError}
          submitFailedFinal={ui.submitFailedFinal}
          onRetrySubmit={flow.retrySubmit}
          renderLayout={(controls, suggestions) => (
            <MatchDock
              dockRef={dockRef ?? localDockRef}
              shellRef={shellRef ?? screenRef}
              shotSinkRef={shotSinkRef}
              collapsed={!dockOpen}
              awaitingImpact={ui.beat === "reveal_awaiting_impact"}
              menuOpen={ui.menuOpen}
              compact={compact}
              firstPrompt={engine.currentPromptIndex === 0}
              controls={controls}
              suggestions={suggestions}
              prompt={(
                <PromptCard
                  prompt={currentPrompt}
                  promptIndex={engine.currentPromptIndex}
                  totalPrompts={engine.totalPrompts}
                  phase={promptPhase}
                  hintText={activeHintForPrompt}
                  verdict={null}
                  extraTimeSeconds={flow.extraTimeSeconds}
                  headingRef={promptHeadingRef}
                  chrome="embedded"
                  hintSlot={
                    ui.verdictOutcome === "timeout" && !visibleResult && promptPhase === "answering" ? (
                      <span className="text-sm font-semibold text-fg-secondary">
                        Time&apos;s up
                      </span>
                    ) : flow.hintVisible ? (
                      <HintButton
                        state={ui.hintLoading ? "loading" : "available"}
                        onRequest={() => {
                          // Pressed from the keyboard: the button is about to go away.
                          if (document.activeElement !== document.body) inputRef.current?.focus({ preventScroll: true });
                          void flow.requestHint();
                        }}
                      />
                    ) : null
                  }
                  timerSlot={
                    promptPhase === "preview" ? (
                      <PreviewRing
                        endsAtPerfMs={flow.previewDeadlinePerfMs}
                        durationMs={MATCH_CONFIG.previewDurationMs}
                      />
                    ) : (
                      <CountdownNumeral
                        deadlinePerfMs={flow.answerDeadlinePerfMs}
                        frozenMsLeft={flow.frozenMsLeft}
                        reducedMotion={reducedMotion}
                        describedById={timerDescId}
                      />
                    )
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
              )}
            />
          )}
        />
      ) : null}

      {pillResult ? (
        <RevealPill
          key={`${engine.matchId}-${pillResult.promptIndex}`}
          result={pillResult}
          rawInput={flow.rawInputs[pillResult.promptIndex] ?? ""}
          skinBonusActive={engine.skinBonusActive}
          isLastPrompt={pillResult.promptIndex >= engine.totalPrompts - 1}
          reducedMotion={reducedMotion}
          hold={visibleResult ? revealHold : null}
          onNext={() => flow.advancePrompt(true)}
          nextRef={nextBtnRef}
          visible={visibleResult !== null}
          menuOpen={ui.menuOpen}
        />
      ) : null}

      {/* 3. Full Time Summary */}
      {summaryOpen && engine.summary ? (
        <FloatingPanel placement="summary">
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
        </FloatingPanel>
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
