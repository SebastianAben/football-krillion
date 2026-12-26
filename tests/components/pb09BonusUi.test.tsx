import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HintButton } from "@/components/match/HintButton";
import { FullTimeCard } from "@/components/match/FullTimeCard";
import { PlayLobby } from "@/components/match/PlayLobby";
import { StageBanner } from "@/components/match/StageBanner";
import type { MatchSummary } from "@/contracts/trivia";
import { SKIN_ROSTER } from "@/repositories/local/skinRoster";

afterEach(cleanup);

const summary = (patch: Partial<MatchSummary>): MatchSummary => ({
  matchId: "m", mode: "casual", totalPrompts: 7, correctCount: 0, baseScore: 270, skinBonusScore: 28, totalScore: 298,
  maxBaseScore: 700, skinBonusActive: true, equippedSkinId: "skin-samba-star", krillCoinsEarned: 52, gachaTicketsEarned: 0,
  results: [], dailyDateUtc: null, completedAtIso: "2026-12-26T09:00:00Z", ...patch,
});
const fullTime = (patch: Partial<MatchSummary>) => render(
  <FullTimeCard summary={summary(patch)} prompts={[]} rawInputs={[]} reducedMotion onShare={vi.fn()} onPlayAgain={vi.fn()}
    onSwitchMode={vi.fn()} onReport={vi.fn()} headingRef={null} />
);

describe("Full Time coins", () => {
  it("say which part came from the skin", () => {
    fullTime({ krillCoinsSkinBonus: 5 });
    expect(screen.getByText(/\+52 Krill Coins \(5 from your skin\)/)).toBeTruthy();
  });
  it("say nothing about the skin when it added none", () => {
    fullTime({ krillCoinsEarned: 47 });
    expect(screen.queryByText(/from your skin/)).toBeNull();
  });
});

describe("the lobby", () => {
  const lobby = (mode: "casual" | "daily" | "ranked") => render(
    <PlayLobby equippedSkin={SKIN_ROSTER.find((s) => s.rarity === "UR")!} selectedMode={mode} onSelectMode={vi.fn()}
      onKickOff={vi.fn()} isStarting={false} isPracticeBuild={false} dailyResetAtIso="2026-12-27T00:00:00Z" />
  );
  it("names every Casual bonus next to the button", () => {
    lobby("casual");
    expect(screen.getByTestId("lobby-casual-perks").textContent).toBe("+20% score · +10% Krill Coins · 1 rarity upgrade per match");
  });
  it.each(["daily", "ranked"] as const)("promises no bonus in %s", (mode) => {
    lobby(mode);
    expect(screen.queryByTestId("lobby-casual-perks")).toBeNull();
  });
});

it("the hint button leaves the cursor in the answer box", () => {
  render(<HintButton state="available" onRequest={vi.fn()} />);
  expect(fireEvent.mouseDown(screen.getByTestId("hint-button"))).toBe(false);
});

it("the goal banner announces a rarity upgrade, and only then", () => {
  const banner = (upgraded: boolean) =>
    <StageBanner outcome="inside_box" animationId="inside_box_near_post_drive" bannerK={2} visible upgraded={upgraded} />;
  const { rerender } = render(banner(true));
  expect(screen.getByTestId("stage-banner-upgrade").textContent).toContain("Rarity upgrade");
  rerender(banner(false));
  expect(screen.queryByTestId("stage-banner-upgrade")).toBeNull();
});
