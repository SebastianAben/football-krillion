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
            krillCoins={300}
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
      expect(screen.queryByTestId("reveal-skin-bonus-pill")).toBeNull();
      expect(screen.queryByTestId("hint-button")).toBeNull();
      expect(screen.queryByTestId("active-hint-badge")).toBeNull();
      expect(screen.queryByTestId("extra-time-chip")).toBeNull();
    }
  );
});

describe("PromptCard eligibility notes", () => {
  const hostPrompt = "Name a country that has hosted or co-hosted the men's World Cup (1930–2026 editions)";
  const hostWindow = "Men’s FIFA World Cup editions from 1930 through 2026, including all co-hosts.";
  const hostRule = "Germany includes 1974 host West Germany.";

  function renderPrompt(promptText: string, eraConstraint: TriviaPromptPublic["eraConstraint"], hintText: string | null = null) {
    return render(
      <PromptCard
        prompt={{ ...PUBLIC_PROMPTS[0]!, promptText, eraConstraint }}
        promptIndex={0}
        totalPrompts={7}
        phase="answering"
        hintText={hintText}
        verdict={null}
        hintSlot={null}
        timerSlot={null}
        bar={null}
        headingRef={createRef()}
      />
    );
  }

  it.each([
    [hostPrompt, hostWindow],
    [`${hostPrompt}. ${hostRule}`, `${hostWindow} ${hostRule}`],
    ["Name a Premier League Golden Boot winner (2010–11 to 2024–25, shared awards count)", "2010-11 through 2024-25 Premier League. Shared awards count."],
    ["Name a player who won the Ballon d’Or between 2000 and 2024", "Men’s Ballon d’Or award years 2000 through 2024, inclusive."],
    ["Name a player who started Brazil's 2002 World Cup final win over Germany", "2002 FIFA World Cup final, 30 June 2002 (Brazil 2–0 Germany)"],
    ["Name a manager who has won the UEFA European Championship (Euro 1992–2024)", "Men’s UEFA EURO 1992 through EURO 2024. EURO 2020 was played in 2021."],
    [hostPrompt, "   "],
    [hostPrompt, null],
  ] as const)("omits redundant or empty notes for %s", (promptText, eraConstraint) => {
    renderPrompt(promptText, eraConstraint);

    expect(screen.queryByText(/Era\s*·/)).toBeNull();
    expect(screen.queryByText("Rules")).toBeNull();
  });

  it("shows only the extra eligibility rule under an unbreakable Rules label alongside a Casual hint", () => {
    renderPrompt(hostPrompt, `${hostWindow} ${hostRule}`, "Europe");

    const label = screen.getByText("Rules");
    expect(label.classList.contains("whitespace-nowrap")).toBe(true);
    expect(label.classList.contains("shrink-0")).toBe(true);
    expect(screen.getByText(hostRule)).toBeTruthy();
    expect(screen.queryByText(hostWindow)).toBeNull();
    expect(screen.queryByText(/Era\s*·/)).toBeNull();
    expect(screen.getByTestId("active-hint-badge").textContent).toContain("Hint · Europe");
  });

  it("preserves an eligibility clause attached to a repeated year window", () => {
    renderPrompt(
      "Name a club a player appeared for (1999–2023)",
      "1999 through 2023, including loans."
    );

    expect(screen.getByText("Including loans.")).toBeTruthy();
  });
});

describe("PB02 Check 4 — AnswerCombobox ARIA & keyboard map", () => {
  it("opens all six desktop suggestions above the card and lets the last option be selected", () => {
    const onSubmitSuggestion = vi.fn();
    const suggestions = rankAutocompleteSuggestions(
      "fixture",
      Array.from({ length: 6 }, (_, index) => ({
        id: `fixture-${index + 1}`,
        canonicalName: `Fixture ${index + 1}`,
        aliases: [],
        category: "club",
        isSyntheticFixture: true,
      })),
      { limit: 6 }
    );

    render(
      <div className="notch-panel">
        <AnswerCombobox
          substate="ready"
          value="fixture"
          onChange={vi.fn()}
          suggestions={suggestions}
          placement="above-card"
          maxVisibleRows={6}
          onSubmitSuggestion={onSubmitSuggestion}
          onSubmitRaw={vi.fn()}
          inputRef={createRef()}
        />
      </div>
    );

    const list = screen.getByRole("listbox");
    const input = screen.getByRole("combobox");
    const options = screen.getAllByRole("option");

    expect(list.classList.contains("absolute")).toBe(true);
    expect(list.classList.contains("flex-col-reverse")).toBe(true);
    expect(list.style.maxHeight).toBe("272px");
    expect(input.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(options).toHaveLength(6);

    fireEvent.pointerDown(options[5]!, { pointerType: "mouse", clientY: 300 });
    fireEvent.pointerUp(options[5]!, { pointerType: "mouse", clientY: 300 });
    expect(onSubmitSuggestion).toHaveBeenCalledExactlyOnceWith(suggestions[5]);
  });

  it.each(["above-card", "above-input"] as const)(
    "keeps the mobile %s sheet above its anchor with a scrollable row budget",
    (placement) => {
      render(
        <AnswerCombobox
          substate="ready"
          value="man"
          onChange={vi.fn()}
          suggestions={rankAutocompleteSuggestions("man", SYNTHETIC_ENTITY_CATALOG)}
          placement={placement}
          maxVisibleRows={3}
          onSubmitSuggestion={vi.fn()}
          onSubmitRaw={vi.fn()}
          inputRef={createRef()}
        />
      );

      const list = screen.getByRole("listbox");
      expect(list.classList.contains("absolute")).toBe(true);
      expect(list.classList.contains("bottom-[calc(100%+6px)]")).toBe(true);
      expect(list.classList.contains("overflow-y-auto")).toBe(true);
      expect(list.parentElement?.className).toBe(placement === "above-card" ? "static" : "relative");
      expect(list.style.maxHeight).toBe("140px");
    }
  );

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
        placement="above-card"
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

    // ArrowUp moves away from the input, toward lower-ranked suggestions.
    fireEvent.keyDown(input, { key: "ArrowUp" });
    expect(input.getAttribute("aria-activedescendant")).toBe(
      "fk-suggestion-opt-0"
    );

    fireEvent.keyDown(input, { key: "ArrowUp" });
    expect(input.getAttribute("aria-activedescendant")).toBe(
      "fk-suggestion-opt-1"
    );

    // ArrowDown moves back toward the best suggestion.
    fireEvent.keyDown(input, { key: "ArrowDown" });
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
  it.each([
    ["screamer", "screamer_30_yard_thunderbastard", "SCREAMER!", 4],
    ["tap_in", "tap_in_back_post", "TAP IN!", 1],
    ["half_field", "half_field_center_circle_lob", "HALF FIELD SHOT!", 5],
    ["miss", "miss_hit_the_woodwork", "OFF THE WOODWORK!", 0],
  ] as const)("keeps the top banner compact and leaves %s announcements to the live region", (outcome, animationId, title, pips) => {
    for (const k of [2, 3, 4] as const) {
      const view = render(<StageBanner outcome={outcome} animationId={animationId} bannerK={k} visible />);
      const banner = screen.getByTestId("stage-banner");
      expect(banner.getAttribute("aria-hidden")).toBe("true");
      expect(banner.dataset.bannerK).toBe(String(Math.min(k, 3)));
      expect(screen.getByTestId("stage-banner-title").textContent).toBe(title);
      expect(screen.getByTestId("goal-pips").dataset.pips).toBe(String(pips));
      view.unmount();
    }
  });

  it("renders all 3 distinct miss banner titles per animationId", () => {
    const { rerender } = render(
      <StageBanner
        outcome="miss"
        animationId="miss_fingertip_save"
        bannerK={2}
        visible
      />
    );
    expect(screen.getByTestId("stage-banner-title").textContent).toBe("SAVED!");

    rerender(
      <StageBanner
        outcome="miss"
        animationId="miss_hit_the_woodwork"
        bannerK={2}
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
        bannerK={2}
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

describe("V-FS5 floating HUD slots", () => {
  it("exposes the core controls and assigns each optional slot to its width class", () => {
    render(
      <MatchHud
        mode="casual"
        promptIndex={0}
        totalPrompts={7}
        shots={[{ status: "current" }, ...Array.from({ length: 6 }, () => ({ status: "upcoming" as const }))]}
        baseScore={75}
        skinBonusScore={18}
        skinBonusActive
        compact
        krillCoins={1240}
        onOpenMenu={vi.fn()}
        theme="matchday"
        isMuted={false}
        motionPref="system"
        effectiveReducedMotion={false}
        onToggleTheme={vi.fn()}
        onToggleSound={vi.fn()}
        onCycleMotion={vi.fn()}
      />
    );

    expect(screen.getByRole("button", { name: "Match menu" }).classList.contains("h-9")).toBe(true);
    expect(screen.getByTestId("hud-mode").textContent).toBe("CASUAL");
    expect(screen.getAllByRole("listitem")).toHaveLength(7);
    expect(screen.getByTestId("hud-base-score").textContent).toBe("75");
    expect(screen.getByTestId("hud-skin-bonus-pill").getAttribute("aria-label")).toBe("Skin bonus 18");

    const slots = [
      ["progress", "min-[375px]:inline"],
      ["krill-coins", "min-[420px]:inline-flex"],
      ["base-label", "lg:inline"],
      ["toggles", "lg:flex"],
      ["wordmark", "min-[1280px]:inline"],
    ];
    for (const [slot, widthClass] of slots) {
      const element = screen.getByTestId(`hud-${slot}`);
      expect(Array.from(element.classList)).toEqual(expect.arrayContaining(["hidden", widthClass]));
    }
  });
});
