import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { GameMode } from "@/contracts/game";
import type { PostMatchRareExample } from "@/contracts/repositories";
import { isSkinBonusActive } from "@/contracts/skins";
import type {
  AnswerEvaluationResult,
  MatchSummary,
  TriviaPromptPublic,
} from "@/contracts/trivia";
import {
  AnswerCombobox,
  CountdownBar,
  CountdownNumeral,
  FullTimeCard,
  HintButton,
  MatchHud,
  PlayLobby,
  PromptCard,
  RevealPanel,
  StageBanner,
} from "@/components/match";
import {
  SYNTHETIC_ENTITY_CATALOG,
  hasAvailableMatchHint,
  rankAutocompleteSuggestions,
} from "@/engine/match";
import {
  SYNTHETIC_FIXTURE_PROMPTS,
  SYNTHETIC_FIXTURE_SKINS,
} from "@/repositories/local";

const PUBLIC_PROMPTS: readonly TriviaPromptPublic[] =
  SYNTHETIC_FIXTURE_PROMPTS.map((p) => ({
    id: p.id,
    promptText: p.promptText,
    category: p.category,
    eraConstraint: p.eraConstraint,
    packId: p.packId,
    packLabel: p.packLabel,
    hintMetadataAvailable: p.hintMetadataAvailable,
    isSyntheticFixture: p.isSyntheticFixture,
  }));

function makeResult(
  overrides: Partial<AnswerEvaluationResult> = {}
): AnswerEvaluationResult {
  return {
    promptId: PUBLIC_PROMPTS[0]!.id,
    promptIndex: 0,
    isCorrect: true,
    normalizedInput: "kylian mbappe",
    matchedCanonicalName: "Kylian Mbappé",
    outcome: "screamer",
    basePoints: 75,
    skinBonusPoints: 11,
    totalPoints: 86,
    communityPickPercentage: 4.2,
    animationId: "screamer_bicycle_scorpion_kick",
    timedOut: false,
    evaluatedAtIso: "2026-12-10T12:00:00.000Z",
    ...overrides,
  };
}

function makeSummary(mode: GameMode): MatchSummary {
  const skinBonusActive = isSkinBonusActive(mode);
  const results = PUBLIC_PROMPTS.map((p, idx) =>
    makeResult({
      promptId: p.id,
      promptIndex: idx,
      outcome: idx === 0 ? "screamer" : "tap_in",
      basePoints: idx === 0 ? 75 : 10,
      skinBonusPoints: skinBonusActive ? (idx === 0 ? 15 : 2) : 0,
      totalPoints: (idx === 0 ? 75 : 10) + (skinBonusActive ? (idx === 0 ? 15 : 2) : 0),
      animationId:
        idx === 0 ? "screamer_bicycle_scorpion_kick" : "tap_in_back_post",
    })
  );
  const baseScore = results.reduce((s, r) => s + r.basePoints, 0);
  const skinBonusScore = results.reduce((s, r) => s + r.skinBonusPoints, 0);

  return {
    matchId: `m-${mode}`,
    mode,
    totalPrompts: 7,
    correctCount: 7,
    baseScore,
    skinBonusScore,
    totalScore: baseScore + skinBonusScore,
    maxBaseScore: 700,
    skinBonusActive,
    equippedSkinId: SYNTHETIC_FIXTURE_SKINS[3]!.id,
    krillCoinsEarned: 40,
    gachaTicketsEarned: 0,
    results,
    dailyDateUtc: mode === "daily" ? "2026-12-10" : null,
    completedAtIso: "2026-12-10T12:00:00.000Z",
  };
}

afterEach(() => {
  cleanup();
});

describe("PB02 Check 2 — Daily & Ranked DOM integrity (no skin bonus pill, Hint button, or extra-time chip)", () => {
  it.each(["daily", "ranked"] as const)(
    "omits skin-bonus pill, Hint button, and extra-time chip in %s mode even with SSR/UR skin",
    (mode) => {
      const ssrSkin = SYNTHETIC_FIXTURE_SKINS.find((s) => s.rarity === "SSR")!;
      const skinBonusActive = isSkinBonusActive(mode);
      const hintVisible = hasAvailableMatchHint(mode, ssrSkin, false);
      const extraTimeSeconds = skinBonusActive ? 2 : 0;

      render(
        <div>
          <MatchHud
            mode={mode}
            promptIndex={0}
            totalPrompts={7}
            shots={[
              { status: "current" },
              { status: "upcoming" },
              { status: "upcoming" },
              { status: "upcoming" },
              { status: "upcoming" },
              { status: "upcoming" },
              { status: "upcoming" },
            ]}
            baseScore={75}
            skinBonusScore={15}
            skinBonusActive={skinBonusActive}
            compact={false}
            onOpenMenu={vi.fn()}
            theme="matchday"
            isMuted={false}
            motionPref="system"
            effectiveReducedMotion={false}
            onToggleTheme={vi.fn()}
            onToggleSound={vi.fn()}
            onCycleMotion={vi.fn()}
          />
          <PromptCard
            prompt={PUBLIC_PROMPTS[0]!}
            promptIndex={0}
            totalPrompts={7}
            phase="answering"
            hintText={null}
            verdict={null}
            extraTimeSeconds={extraTimeSeconds}
            hintSlot={
              hintVisible ? (
                <HintButton state="available" onRequest={vi.fn()} />
              ) : null
            }
            timerSlot={
              <CountdownNumeral
                deadlinePerfMs={null}
                frozenMsLeft={25_000}
                reducedMotion
              />
            }
            bar={
              <CountdownBar
                deadlinePerfMs={null}
                totalMs={25_000}
                frozenMsLeft={25_000}
              />
            }
            headingRef={createRef()}
          />
          <RevealPanel
            result={makeResult({ skinBonusPoints: 15 })}
            rawInput="Kylian Mbappé"
            skinBonusActive={skinBonusActive}
            isLastPrompt={false}
            reducedMotion
            hold={null}
            onNext={vi.fn()}
            nextRef={createRef()}
          />
        </div>
      );

      expect(screen.queryByTestId("hud-skin-bonus-pill")).toBeNull();
      expect(screen.queryByTestId("hud-skin-bonus-pill-desktop")).toBeNull();
      expect(screen.queryByTestId("reveal-skin-bonus-pill")).toBeNull();
      expect(screen.queryByTestId("hint-button")).toBeNull();
      expect(screen.queryByTestId("extra-time-chip")).toBeNull();
    }
  );
});

describe("PB02 Check 4 — AnswerCombobox ARIA & keyboard map", () => {
  it("supports aria-expanded, aria-activedescendant, ArrowDown/ArrowUp/Enter submit, and Escape without clearing text", () => {
    const onSubmitSuggestion = vi.fn();
    const onSubmitRaw = vi.fn();
    const onChange = vi.fn();
    const suggestions = rankAutocompleteSuggestions("man", SYNTHETIC_ENTITY_CATALOG, {
      category: "club",
      limit: 6,
    });
    expect(suggestions.length).toBeGreaterThanOrEqual(2);

    render(
      <AnswerCombobox
        substate="ready"
        value="man"
        onChange={onChange}
        suggestions={suggestions}
        placement="below"
        maxVisibleRows={6}
        onSubmitSuggestion={onSubmitSuggestion}
        onSubmitRaw={onSubmitRaw}
        inputRef={createRef()}
      />
    );

    const input = screen.getByRole("combobox");
    expect(input.getAttribute("aria-expanded")).toBe("true");
    expect(input.getAttribute("aria-controls")).toBe("fk-suggestions");
    expect(input.getAttribute("aria-activedescendant")).toBeNull();

    // ArrowDown highlights first option (index 0), second ArrowDown highlights index 1
    fireEvent.keyDown(input, { key: "ArrowDown" });
    expect(input.getAttribute("aria-activedescendant")).toBe(
      "fk-suggestion-opt-0"
    );

    fireEvent.keyDown(input, { key: "ArrowDown" });
    expect(input.getAttribute("aria-activedescendant")).toBe(
      "fk-suggestion-opt-1"
    );

    // ArrowUp returns to index 0
    fireEvent.keyDown(input, { key: "ArrowUp" });
    expect(input.getAttribute("aria-activedescendant")).toBe(
      "fk-suggestion-opt-0"
    );

    // Escape closes list WITHOUT clearing text
    fireEvent.keyDown(input, { key: "Escape" });
    expect(input.getAttribute("aria-expanded")).toBe("false");
    expect((input as HTMLInputElement).value).toBe("man");
    expect(onChange).not.toHaveBeenCalled();

    // ArrowDown re-opens list at index 0, then Enter submits that active entity
    fireEvent.keyDown(input, { key: "ArrowDown" });
    expect(input.getAttribute("aria-expanded")).toBe("true");
    expect(input.getAttribute("aria-activedescendant")).toBe(
      "fk-suggestion-opt-0"
    );

    fireEvent.keyDown(input, { key: "Enter" });
    expect(onSubmitSuggestion).toHaveBeenCalledTimes(1);
    expect(onSubmitSuggestion).toHaveBeenCalledWith(suggestions[0]);
    expect(onSubmitRaw).not.toHaveBeenCalled();
  });
});

describe("PB02 Check 5 — Pick-rate line omitted when communityPickPercentage is null", () => {
  it("renders pick rate when present and omits it when null", () => {
    const { rerender } = render(
      <RevealPanel
        result={makeResult({ communityPickPercentage: 4.2 })}
        rawInput="Kylian Mbappé"
        skinBonusActive={false}
        isLastPrompt={false}
        reducedMotion
        hold={null}
        onNext={vi.fn()}
        nextRef={createRef()}
      />
    );
    expect(screen.getByTestId("reveal-pick-rate").textContent).toBe(
      "Picked by 4.2% of players"
    );

    rerender(
      <RevealPanel
        result={makeResult({
          isCorrect: false,
          outcome: "miss",
          basePoints: 0,
          skinBonusPoints: 0,
          totalPoints: 0,
          matchedCanonicalName: null,
          communityPickPercentage: null,
          animationId: "miss_fingertip_save",
        })}
        rawInput="Wrong Guess"
        skinBonusActive={false}
        isLastPrompt={false}
        reducedMotion
        hold={null}
        onNext={vi.fn()}
        nextRef={createRef()}
      />
    );
    expect(screen.queryByTestId("reveal-pick-rate")).toBeNull();
  });
});

describe("PB02 Check 6 — CountdownNumeral & CountdownBar clip-path invariants", () => {
  it("renders 1 at 1ms remaining and 0 only at <= 0ms, and CountdownBar animates clip-path not scaleX", () => {
    const { rerender } = render(
      <div>
        <CountdownNumeral
          deadlinePerfMs={null}
          frozenMsLeft={1}
          reducedMotion
        />
        <CountdownBar
          deadlinePerfMs={null}
          totalMs={25_000}
          frozenMsLeft={5000}
        />
      </div>
    );
    expect(screen.getByTestId("countdown-numeral").textContent).toBe("1");
    const fill = screen.getByTestId("countdown-bar-fill");
    expect(fill.style.clipPath).toContain("inset(");
    expect(fill.style.transform).toBe("");

    rerender(
      <CountdownNumeral deadlinePerfMs={null} frozenMsLeft={0} reducedMotion />
    );
    expect(screen.getByTestId("countdown-numeral").textContent).toBe("0");
  });
});

describe("PB02 Check 7 — Distinct miss banner titles & Post-match rare example visibility (PO decision O5)", () => {
  it("renders all 3 distinct miss banner titles per animationId", () => {
    const { rerender } = render(
      <StageBanner
        outcome="miss"
        animationId="miss_fingertip_save"
        stageCssWidth={320}
        visible
      />
    );
    expect(screen.getByTestId("stage-banner-title").textContent).toBe("SAVED!");

    rerender(
      <StageBanner
        outcome="miss"
        animationId="miss_hit_the_woodwork"
        stageCssWidth={320}
        visible
      />
    );
    expect(screen.getByTestId("stage-banner-title").textContent).toBe(
      "OFF THE WOODWORK!"
    );

    rerender(
      <StageBanner
        outcome="miss"
        animationId="miss_skied_over_the_bar"
        stageCssWidth={320}
        visible
      />
    );
    expect(screen.getByTestId("stage-banner-title").textContent).toBe(
      "OVER THE BAR!"
    );
  });

  it("strictly hides rare example answers in Daily and shows them in Casual & Ranked FullTimeCard", () => {
    const rareExamples: Readonly<Record<string, PostMatchRareExample>> = {
      [PUBLIC_PROMPTS[0]!.id]: {
        canonicalName: "Martin Ødegaard",
        tier: "half_field",
      },
    };

    const { rerender } = render(
      <FullTimeCard
        summary={makeSummary("daily")}
        prompts={PUBLIC_PROMPTS}
        rawInputs={PUBLIC_PROMPTS.map(() => "Kylian Mbappé")}
        reducedMotion
        rareExamples={rareExamples}
        onShare={vi.fn()}
        onPlayAgain={vi.fn()}
        onSwitchMode={vi.fn()}
        onReport={vi.fn()}
        headingRef={createRef()}
      />
    );
    // Row 0 is expanded by default (best shot = 75 pts)
    expect(screen.queryByTestId("rare-example-answer-0")).toBeNull();
    expect(screen.queryByText(/Martin Ødegaard/)).toBeNull();

    // Casual shows the rare example answer
    rerender(
      <FullTimeCard
        summary={makeSummary("casual")}
        prompts={PUBLIC_PROMPTS}
        rawInputs={PUBLIC_PROMPTS.map(() => "Kylian Mbappé")}
        reducedMotion
        rareExamples={rareExamples}
        onShare={vi.fn()}
        onPlayAgain={vi.fn()}
        onSwitchMode={vi.fn()}
        onReport={vi.fn()}
        headingRef={createRef()}
      />
    );
    expect(screen.getByTestId("rare-example-answer-0").textContent).toContain(
      "Martin Ødegaard"
    );

    // Ranked also shows the rare example answer
    rerender(
      <FullTimeCard
        summary={makeSummary("ranked")}
        prompts={PUBLIC_PROMPTS}
        rawInputs={PUBLIC_PROMPTS.map(() => "Kylian Mbappé")}
        reducedMotion
        rareExamples={rareExamples}
        onShare={vi.fn()}
        onPlayAgain={vi.fn()}
        onSwitchMode={vi.fn()}
        onReport={vi.fn()}
        headingRef={createRef()}
      />
    );
    expect(screen.getByTestId("rare-example-answer-0").textContent).toContain(
      "Martin Ødegaard"
    );
  });

  it("hides Practice build and Sample badges when real non-synthetic curated prompts are served", () => {
    const realPrompts: readonly TriviaPromptPublic[] = PUBLIC_PROMPTS.map(
      (p) => ({
        ...p,
        answerEntityType: p.category,
        isSyntheticFixture: false,
      })
    );

    render(
      <div>
        <PlayLobby
          selectedMode="casual"
          onSelectMode={vi.fn()}
          equippedSkin={SYNTHETIC_FIXTURE_SKINS[0]!}
          dailyResetAtIso="2026-12-11T00:00:00.000Z"
          isStarting={false}
          onKickOff={vi.fn()}
          isPracticeBuild={false}
        />
        <FullTimeCard
          summary={makeSummary("casual")}
          prompts={realPrompts}
          rawInputs={realPrompts.map(() => "Kylian Mbappé")}
          reducedMotion
          rareExamples={{}}
          onShare={vi.fn()}
          onPlayAgain={vi.fn()}
          onSwitchMode={vi.fn()}
          onReport={vi.fn()}
          headingRef={createRef()}
        />
      </div>
    );

    expect(screen.queryByText(/Practice build/i)).toBeNull();
    expect(screen.queryByText(/^Sample$/)).toBeNull();
  });
});
