import { createRef, useState } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AnswerCombobox } from "@/components/match/AnswerCombobox";
import { FullTimeCard } from "@/components/match/FullTimeCard";
import { ReportMissingAnswerSheet } from "@/components/match/ReportMissingAnswerSheet";
import { FootballKrillionShell } from "@/components/shell/FootballKrillionShell";
import { MATCH_CONFIG } from "@/contracts/game";
import type { MatchSummary } from "@/contracts/trivia";
import type { AutocompleteSuggestion } from "@/engine/match/normalize";
import {
  LOCAL_PREFERENCES_STORAGE_KEY, SYNTHETIC_FIXTURE_PROMPTS,
  createLocalMatchRepository, createLocalUserPreferencesRepository,
} from "@/repositories/local";
import { WALLET_CACHE_STORAGE_KEY } from "@/repositories/api";
import { createMemoryWallet } from "../helpers/memoryWallet";

vi.mock("@/components/stage/PixelStadiumStage", () => ({ PixelStadiumStage: () => null }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
});

describe("answer field", () => {
  function mount(suggestions: readonly AutocompleteSuggestion[] = []) {
    const onSubmitRaw = vi.fn();
    function Field() {
      const [value, setValue] = useState("");
      return (
        <AnswerCombobox substate="ready" value={value} onChange={setValue} suggestions={suggestions} placement="above-card"
          maxVisibleRows={3} onSubmitSuggestion={vi.fn()} onSubmitRaw={onSubmitRaw} inputRef={createRef()} />
      );
    }
    render(<Field />);
    return { input: screen.getByRole<HTMLInputElement>("combobox"), onSubmitRaw };
  }

  it("leaves Enter to an input method that is still composing", () => {
    const { input, onSubmitRaw } = mount();
    fireEvent.change(input, { target: { value: "kan" } });
    fireEvent.keyDown(input, { key: "Enter", isComposing: true });
    fireEvent.keyDown(input, { key: "Enter", keyCode: 229 });
    expect(onSubmitRaw).not.toHaveBeenCalled();
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onSubmitRaw).toHaveBeenCalledWith("kan");
  });

  it("a scroll over the list or a mouse at rest does not choose the answer for Enter", () => {
    const { input, onSubmitRaw } = mount([{
      entity: { id: "e", canonicalName: "Denmark", normalizedCanonical: "denmark", category: "country", aliases: [] },
      matchKind: "contains", score: 1,
    } as unknown as AutocompleteSuggestion]);
    fireEvent.change(input, { target: { value: "mar" } });
    const row = screen.getByRole("option");
    fireEvent.pointerDown(row, { pointerType: "touch" });
    fireEvent.pointerCancel(row, { pointerType: "touch" });
    fireEvent.mouseEnter(row);
    fireEvent.mouseMove(row, { movementX: 0, movementY: 0 });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onSubmitRaw).toHaveBeenCalledWith("mar");
  });

  it("cannot hold more than the server accepts", () => {
    expect(mount().input.maxLength).toBe(MATCH_CONFIG.maxAnswerLength);
  });
});

it("the Full Time total never counts up from below zero", () => {
  const frames: FrameRequestCallback[] = [];
  vi.stubGlobal("requestAnimationFrame", (run: FrameRequestCallback) => frames.push(run));
  vi.stubGlobal("cancelAnimationFrame", () => {});
  const summary = {
    matchId: "m", mode: "casual", totalPrompts: 7, correctCount: 0, baseScore: 500, skinBonusScore: 0, totalScore: 500,
    maxBaseScore: 700, skinBonusActive: false, equippedSkinId: null, krillCoinsEarned: 0, gachaTicketsEarned: 0,
    results: [], dailyDateUtc: null, completedAtIso: "2026-12-24T07:00:00.000Z",
  } as unknown as MatchSummary;
  const { container } = render(
    <FullTimeCard summary={summary} prompts={[]} rawInputs={[]} reducedMotion={false} rareExamples={{}} dailyStreak={undefined as never}
      onShare={vi.fn()} onPlayAgain={vi.fn()} onSwitchMode={vi.fn()} onReport={vi.fn()} headingRef={createRef()} />,
  );
  // A frame's timestamp is when the frame began, which can be before the effect ran.
  act(() => frames.at(-1)!(performance.now() - 40));
  expect(container.textContent).not.toMatch(/[-−]\d/);
});

it("a report that fails to send says so and keeps the text", async () => {
  const onSubmit = vi.fn().mockRejectedValue(new Error("offline"));
  render(<ReportMissingAnswerSheet open prompts={SYNTHETIC_FIXTURE_PROMPTS} initialPromptIndex={0} onSubmit={onSubmit} onClose={vi.fn()} />);
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 5)); });
  const field = screen.getByLabelText<HTMLInputElement>(/think should count/);
  fireEvent.change(field, { target: { value: "A name" } });
  fireEvent.click(screen.getByText("Send report"));
  expect((await screen.findByRole("alert")).textContent).toMatch(/Couldn.t send the report/);
  expect(field.value).toBe("A name");
  expect(screen.queryByText(/saved on this device/)).toBeNull();
});

describe("browser storage", () => {
  it("two saves at once keep both settings", async () => {
    const a = createLocalUserPreferencesRepository(), b = createLocalUserPreferencesRepository();
    await Promise.all([a.savePreferences({ isMuted: true }), b.savePreferences({ equippedSkinId: "x" })]);
    expect(await a.getPreferences()).toMatchObject({ isMuted: true, equippedSkinId: "x" });
  });

  it("damaged rows in the match history are skipped", async () => {
    localStorage.setItem("football_krillion:recent_matches:v1", JSON.stringify([null, 7, { matchId: "no results" }]));
    expect(await createLocalMatchRepository().listRecentMatches()).toEqual([]);
  });

  it("an open tab follows the sound setting and the coins of another tab", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: "offline" }, { status: 503 })));
    const { change, current } = createMemoryWallet();
    const save = () => localStorage.setItem(WALLET_CACHE_STORAGE_KEY, JSON.stringify(current()));
    save();
    const tab = within(render(<FootballKrillionShell initialTheme="matchday" initialMotionPreference="reduce" />).container);
    await waitFor(() => expect(tab.getByTestId("header-krill-coins").textContent).toContain("300"));
    await act(async () => {
      change({ krillCoins: 370 });
      save();
      await createLocalUserPreferencesRepository().savePreferences({ isMuted: true });
      for (const key of [WALLET_CACHE_STORAGE_KEY, LOCAL_PREFERENCES_STORAGE_KEY]) window.dispatchEvent(new StorageEvent("storage", { key }));
    });
    await waitFor(() => expect(tab.getByTestId("header-krill-coins").textContent).toContain("370"));
    expect(tab.getByTestId("header-sound-toggle").getAttribute("aria-label")).toBe("Sound: Muted");
  });
});

it("the lobby offers to resume a Daily that was interrupted", async () => {
  const day = new Date().toISOString().slice(0, 10);
  vi.stubGlobal("fetch", vi.fn(async (url: string) =>
    String(url).includes("daily-status")
      ? Response.json({
          serverDailyDateUtc: day, dailyNumber: 1, nextResetAtUtcIso: `${day}T23:59:59.999Z`,
          attempt: { matchId: "fk-daily-1", summary: null },
        })
      : Response.json({ error: "offline" }, { status: 503 })));
  await createLocalUserPreferencesRepository().savePreferences({ lastMode: "daily" });
  render(<FootballKrillionShell initialTheme="matchday" initialMotionPreference="reduce" />);
  await waitFor(() => expect(screen.getByTestId("kick-off-button").textContent).toBe("Resume Daily"));
  expect(screen.getByTestId("mode-card-daily").textContent).toContain("Match in progress. The clock is still running.");
});

it("a wallet answer from before an equip does not take the new skin off", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: "offline" }, { status: 503 })));
  const { repo, current } = createMemoryWallet({ ownedSkinIds: ["skin-penguin", "skin-samba-star"] });
  const { container } = render(<FootballKrillionShell initialTheme="matchday" initialMotionPreference="reduce" walletRepo={repo} />);
  await waitFor(() => expect(repo.getWallet).toHaveBeenCalled());
  await act(async () => {});
  const old = current();
  let answer = () => {};
  repo.getWallet.mockImplementationOnce(() => new Promise((resolve) => { answer = () => resolve(old); }));
  fireEvent.click(within(container).getAllByRole("button", { name: "Locker Room" })[0]!);
  fireEvent.click(screen.getByTestId("skin-card-skin-samba-star"));
  await act(async () => {});
  await act(async () => answer());
  expect(screen.getByTestId("skin-card-skin-samba-star").getAttribute("aria-pressed")).toBe("true");
  expect(repo.getWallet.mock.calls.length).toBeGreaterThanOrEqual(3);
});
