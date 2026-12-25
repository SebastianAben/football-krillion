import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { GACHA_ECONOMY } from "@/contracts/gacha";
import { GOAL_TIER_BASE_POINTS, MATCH_CONFIG, type GoalTier } from "@/contracts/game";
import { calculateKrillCoinsReward } from "@/engine/match/casualBonus";
import { createInitialMatchState, matchReducer } from "@/engine/match/matchReducer";
import { normalizeFootballText } from "@/engine/match/normalize";
import { createLocalMatchRepository } from "@/repositories/local/localMatchRepository";
import { SKIN_ROSTER } from "@/repositories/local/skinRoster";
import { SYNTHETIC_FIXTURE_PROMPTS } from "@/repositories/local/syntheticFixtures";
import type {
  CuratedEntityRecord,
  CuratedPromptRecord,
  LoadedTriviaDataset,
} from "@/server/trivia/datasetLoader";
import {
  createLocalServerStore,
  createServerTriviaService,
  type StoredServerMatch,
} from "@/server/trivia/serverTriviaService";
import {
  createLocalWalletStore,
  createWalletService,
} from "@/server/wallet";

const DEVICE_A = "14f8422c-53e9-4734-9b39-033bd511f232";
const DEVICE_B = "fd08f555-0c6d-42cc-9e2c-06a771647cbb";
const BASE_TIME = Date.parse("2026-12-25T12:00:00.000Z");

const tempDirs: string[] = [];
function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "fk-match-wallet-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

function buildDataset(count = 16): LoadedTriviaDataset {
  const prompts: CuratedPromptRecord[] = [];
  const entities: CuratedEntityRecord[] = [];
  const tiers: GoalTier[] = ["tap_in", "inside_box", "outside_box", "screamer", "half_field"];

  for (let i = 1; i <= count; i += 1) {
    const promptId = `mw-prompt-${String(i).padStart(2, "0")}`;
    const answers = tiers.map((tier, tierIdx) => {
      const canonicalName = `Player ${i} ${tier.replace("_", " ")}`;
      const normalizedCanonical = normalizeFootballText(canonicalName);
      entities.push({
        id: `ent-${i}-${tierIdx}`,
        canonicalName,
        normalizedCanonical,
        aliases: [`p${i}t${tierIdx}`],
        subtitle: "Europe · Forward",
        category: "player",
      });
      return {
        id: `${promptId}-ans-${tierIdx}`,
        promptId,
        canonicalName,
        normalizedCanonical,
        aliases: [`p${i}t${tierIdx}`],
        rarityTier: tier,
        basePoints: GOAL_TIER_BASE_POINTS[tier],
        pickCount: [500, 200, 100, 40, 2][tierIdx]!,
        hintCountry: "England",
        hintEra: "2010s",
      };
    });

    prompts.push({
      id: promptId,
      promptText: `SYNTHETIC_FIXTURE Prompt #${i}`,
      questionText: `SYNTHETIC_FIXTURE Prompt #${i}`,
      cutoffNote: "Up to 2025/26",
      eraConstraint: "Up to 2025/26",
      category: "player",
      answerEntityType: "player",
      modePools: ["daily", "casual", "ranked"],
      scheduledDate: null,
      sourceNote: "SYNTHETIC_FIXTURE",
      verifiedAt: "2026-12-25",
      packId: "curated-core",
      packLabel: "Curated Core",
      hintMetadataAvailable: true,
      answers,
    });
  }

  return { prompts, entities, isSyntheticFallback: false };
}

function playAllPrompts(
  service: ReturnType<typeof createServerTriviaService>,
  dataset: LoadedTriviaDataset,
  matchId: string,
  prompts: readonly { id: string }[],
  clock: { ms: number },
  clientId: string,
  mode: "all_correct" | "one_wrong_rest_timeout" | "all_timeout"
): void {
  for (let i = 0; i < prompts.length; i += 1) {
    clock.ms += MATCH_CONFIG.previewDurationMs;
    const prompt = dataset.prompts.find((p) => p.id === prompts[i]!.id)!;
    if (mode === "all_correct") {
      // tap_in = 10 pts each -> 70 baseScore total
      const tapIn = prompt.answers.find((a) => a.rarityTier === "tap_in")!;
      service.evaluateAnswer(matchId, { promptId: prompt.id, rawInput: tapIn.canonicalName }, clientId);
    } else if (mode === "one_wrong_rest_timeout") {
      if (i === 0) {
        service.evaluateAnswer(matchId, { promptId: prompt.id, rawInput: "Definitely Wrong" }, clientId);
      } else {
        service.evaluateAnswer(matchId, { promptId: prompt.id, rawInput: "", timedOut: true }, clientId);
      }
    } else {
      service.evaluateAnswer(matchId, { promptId: prompt.id, rawInput: "", timedOut: true }, clientId);
    }
    if (i < prompts.length - 1) {
      service.advancePrompt(matchId, clientId, { fromPromptIndex: i });
    }
  }
}

describe("Match & Wallet integration + PB08 coin rule", () => {
  it("replaces unowned skins with wallet equipped skin, uses starter without clientId or when wallet is unreadable", () => {
    const dir = makeTempDir();
    const walletFile = join(dir, "wallets.json");
    const walletStore = createLocalWalletStore({ persistFilePath: walletFile });
    const wallet = createWalletService({ store: walletStore });
    const dataset = buildDataset(16);
    const service = createServerTriviaService({
      dataset,
      store: createLocalServerStore({ persistFilePath: null }),
      wallet,
      now: () => BASE_TIME,
    });

    // Unowned Mythic Wildcat -> replaced by wallet's equipped starter skin (skin-penguin)
    const replaced = service.createMatch({
      mode: "casual",
      clientId: DEVICE_A,
      equippedSkinId: "fixture-skin-mascot-crossover",
    });
    expect(replaced.equippedSkinId).toBe(GACHA_ECONOMY.starterSkinId);

    // Import legacy Playmaker -> now owned & equipped -> kept when requested
    wallet.importLegacyWallet(DEVICE_A, { krillCoins: 300 });
    const owned = service.createMatch({
      mode: "casual",
      clientId: DEVICE_A,
      equippedSkinId: GACHA_ECONOMY.legacyStarterSkinId,
    });
    expect(owned.equippedSkinId).toBe(GACHA_ECONOMY.legacyStarterSkinId);

    // No clientId -> starter skin even if requesting Wildcat
    const anonymous = service.createMatch({
      mode: "casual",
      equippedSkinId: "fixture-skin-mascot-crossover",
    });
    expect(anonymous.equippedSkinId).toBe(GACHA_ECONOMY.starterSkinId);

    // Corrupt wallet file -> createMatch still succeeds using starter skin
    writeFileSync(walletFile, "{corrupt", "utf-8");
    const fallback = service.createMatch({
      mode: "casual",
      clientId: DEVICE_A,
      equippedSkinId: "fixture-skin-mascot-crossover",
    });
    expect(fallback.equippedSkinId).toBe(GACHA_ECONOMY.starterSkinId);
  });

  it("pays match coins once per matchId, handles coinsPending on wallet failure, and never pays pre-PB08 matches", () => {
    const dir = makeTempDir();
    const walletFile = join(dir, "wallets.json");
    const lockFile = `${walletFile}.lock`;
    const triviaFile = join(dir, "state.json");
    const dataset = buildDataset(16);
    const clock = { ms: BASE_TIME };

    const walletStore = createLocalWalletStore({
      persistFilePath: walletFile,
      lockWaitTimeoutMs: 30,
    });
    const wallet = createWalletService({ store: walletStore });
    const triviaStore = createLocalServerStore({ persistFilePath: triviaFile });
    const service = createServerTriviaService({
      dataset,
      store: triviaStore,
      wallet,
      now: () => clock.ms,
    });

    // 1. Normal finished Daily: 7x tap_in (70 pts) -> 20 base + 7 pts + 80 daily bonus = 107 coins
    const daily = service.createMatch({ mode: "daily", clientId: DEVICE_A });
    playAllPrompts(service, dataset, daily.matchId, daily.prompts, clock, DEVICE_A, "all_correct");
    const dailyDone = service.completeMatch(daily.matchId, {}, DEVICE_A);
    expect(dailyDone.summary.krillCoinsDailyBonus).toBe(GACHA_ECONOMY.dailyFinishedBonusCoins);
    expect(dailyDone.summary.krillCoinsEarned).toBe(20 + 7 + 80);
    expect(wallet.getWallet(DEVICE_A).krillCoins).toBe(300 + 107);

    // Repeating completeMatch never pays twice
    service.completeMatch(daily.matchId, {}, DEVICE_A);
    expect(wallet.getWallet(DEVICE_A).krillCoins).toBe(300 + 107);

    // 2. Pending payment when wallet is busy during completeMatch -> paid on next wallet read
    const casual1 = service.createMatch({ mode: "casual", clientId: DEVICE_A });
    playAllPrompts(service, dataset, casual1.matchId, casual1.prompts, clock, DEVICE_A, "all_correct");
    // Lock wallet so payment fails with WALLET_BUSY
    writeFileSync(lockFile, JSON.stringify({ pid: 999999, createdAtMs: Date.now() }));
    const pendingRes = service.completeMatch(casual1.matchId, {}, DEVICE_A);
    expect(pendingRes.summary.krillCoinsEarned).toBe(27);
    expect(pendingRes.summary.krillCoinsDailyBonus).toBeUndefined();
    expect(triviaStore.getMatch(casual1.matchId)?.coinsPending).toBe(true);
    expect(wallet.getWallet(DEVICE_A).krillCoins).toBe(407); // Still busy -> unpaid

    // Release lock -> reading wallet drains coinsPending once!
    rmSync(lockFile, { force: true });
    expect(wallet.getWallet(DEVICE_A).krillCoins).toBe(407 + 27);
    expect(triviaStore.getMatch(casual1.matchId)?.coinsPending).toBeFalsy();
    // Reading again or repeating completeMatch never pays a second time
    expect(wallet.getWallet(DEVICE_A).krillCoins).toBe(434);
    service.completeMatch(casual1.matchId, {}, DEVICE_A);
    expect(wallet.getWallet(DEVICE_A).krillCoins).toBe(434);

    // 3. Pending payment drained by repeating completeMatch
    const casual2 = service.createMatch({ mode: "casual", clientId: DEVICE_B });
    playAllPrompts(service, dataset, casual2.matchId, casual2.prompts, clock, DEVICE_B, "all_correct");
    writeFileSync(lockFile, JSON.stringify({ pid: 999999, createdAtMs: Date.now() }));
    service.completeMatch(casual2.matchId, {}, DEVICE_B);
    expect(triviaStore.getMatch(casual2.matchId)?.coinsPending).toBe(true);
    rmSync(lockFile, { force: true });
    service.completeMatch(casual2.matchId, {}, DEVICE_B);
    expect(wallet.getWallet(DEVICE_B).krillCoins).toBe(327);
    expect(triviaStore.getMatch(casual2.matchId)?.coinsPending).toBeFalsy();

    // 4. Pre-PB08 completed match (no coinsPending property) is NEVER paid when completeMatch is repeated
    const prePb08Match: StoredServerMatch = {
      matchId: "fk-casual-pre-pb08-legacy",
      clientId: DEVICE_B,
      mode: "casual",
      theme: "matchday",
      equippedSkinId: GACHA_ECONOMY.legacyStarterSkinId,
      skinBonusActive: true,
      promptIds: dataset.prompts.slice(0, 7).map((p) => p.id),
      currentPromptIndex: 6,
      promptStartedAtMs: BASE_TIME,
      previewEndsAtMs: BASE_TIME + 3000,
      answerDeadlineMs: BASE_TIME + 28000,
      answerDurationMs: 25000,
      hintUsed: false,
      rarityUpgradeUsed: false,
      playerSubmittedAnswer: true,
      animationSelector: { lastVariant: null, lastAnimationByOutcome: {} },
      results: [],
      baseScore: 500,
      skinBonusScore: 50,
      totalScore: 550,
      dailyDateUtc: null,
      startedAtIso: new Date(BASE_TIME).toISOString(),
      completedAtIso: new Date(BASE_TIME + 10_000).toISOString(),
      summary: {
        matchId: "fk-casual-pre-pb08-legacy",
        mode: "casual",
        totalPrompts: 7,
        correctCount: 5,
        baseScore: 500,
        skinBonusScore: 50,
        totalScore: 550,
        maxBaseScore: 700,
        skinBonusActive: true,
        equippedSkinId: GACHA_ECONOMY.legacyStarterSkinId,
        krillCoinsEarned: 77,
        gachaTicketsEarned: 0,
        results: [],
        dailyDateUtc: null,
        completedAtIso: new Date(BASE_TIME + 10_000).toISOString(),
      },
    };
    triviaStore.saveMatch(prePb08Match);
    service.completeMatch(prePb08Match.matchId, {}, DEVICE_B);
    expect(wallet.getWallet(DEVICE_B).krillCoins).toBe(327);
  });

  it("closes the quit loophole and applies the PB08 coin rule across server, reducer, and localMatchRepository", async () => {
    const epicSkin = SKIN_ROSTER.find((s) => s.rarity === "SR")!;
    const dataset = buildDataset(16);
    const clock = { ms: BASE_TIME };
    const service = createServerTriviaService({
      dataset,
      store: createLocalServerStore({ persistFilePath: null }),
      now: () => clock.ms,
    });

    // Quit loophole: 1 wrong answer then quit -> 0 base coins + 0 pts = 0 coins
    const loophole = service.createMatch({ mode: "casual", clientId: DEVICE_A, equippedSkinId: epicSkin.id });
    clock.ms += MATCH_CONFIG.previewDurationMs;
    service.evaluateAnswer(loophole.matchId, { promptId: loophole.prompts[0]!.id, rawInput: "Wrong Guess" }, DEVICE_A);
    const loopholeDone = service.completeMatch(loophole.matchId, { forfeit: true }, DEVICE_A);
    expect(loopholeDone.summary.krillCoinsEarned).toBe(0);
    expect(loopholeDone.summary.krillCoinsDailyBonus).toBeUndefined();

    // All 7 prompts timed out (0 submitted answers) -> 0 coins even when not forfeited
    const afkDaily = service.createMatch({ mode: "daily", clientId: DEVICE_A });
    playAllPrompts(service, dataset, afkDaily.matchId, afkDaily.prompts, clock, DEVICE_A, "all_timeout");
    const afkDone = service.completeMatch(afkDaily.matchId, {}, DEVICE_A);
    expect(afkDone.summary.krillCoinsEarned).toBe(0);
    expect(afkDone.summary.krillCoinsDailyBonus).toBeUndefined();

    // All 7 played with 1 wrong answer + 6 timeouts -> gets 20 base (+ 80 daily bonus for Daily)
    const triedDaily = service.createMatch({ mode: "daily", clientId: DEVICE_B });
    playAllPrompts(service, dataset, triedDaily.matchId, triedDaily.prompts, clock, DEVICE_B, "one_wrong_rest_timeout");
    const triedDone = service.completeMatch(triedDaily.matchId, {}, DEVICE_B);
    expect(triedDone.summary.krillCoinsEarned).toBe(100);
    expect(triedDone.summary.krillCoinsDailyBonus).toBe(80);

    // Direct helper check: Epic +10% applies in Casual only, never Daily or Ranked
    expect(
      calculateKrillCoinsReward("casual", 100, epicSkin, { completedAllPrompts: true, hasSubmittedAnswer: true })
    ).toMatchObject({ baseCoins: 30, dailyBonusCoins: 0, skinBonusCoins: 3, totalCoins: 33 });
    expect(
      calculateKrillCoinsReward("daily", 100, epicSkin, { completedAllPrompts: true, hasSubmittedAnswer: true })
    ).toMatchObject({ baseCoins: 30, dailyBonusCoins: 80, skinBonusCoins: 0, totalCoins: 110 });
    expect(
      calculateKrillCoinsReward("daily", 100, epicSkin, { completedAllPrompts: false, hasSubmittedAnswer: true })
    ).toMatchObject({ baseCoins: 10, dailyBonusCoins: 0, skinBonusCoins: 0, totalCoins: 10 });

    // Reducer check: finished Daily includes krillCoinsDailyBonus = 80
    let state = matchReducer(createInitialMatchState(), {
      type: "START_MATCH",
      matchId: "red-daily",
      mode: "daily",
      theme: "matchday",
      prompts: SYNTHETIC_FIXTURE_PROMPTS.map((p) => ({
        id: p.id,
        promptText: p.promptText,
        category: p.category,
        eraConstraint: p.eraConstraint,
        packId: p.packId,
        packLabel: p.packLabel,
        hintMetadataAvailable: p.hintMetadataAvailable,
      })),
      equippedSkin: epicSkin,
      nowMs: 1_000,
      dailyDateUtc: "2026-12-25",
    });
    for (let i = 0; i < 7; i += 1) {
      state = matchReducer(state, { type: "BEGIN_ANSWERING", nowMs: 4_000 + i * 10_000 });
      state = matchReducer(state, {
        type: "SUBMIT_ANSWER",
        evaluation: {
          promptId: state.prompts[i]!.id,
          promptIndex: i,
          isCorrect: false,
          normalizedInput: "wrong",
          matchedCanonicalName: null,
          outcome: "miss",
          basePoints: 0,
          skinBonusPoints: 0,
          totalPoints: 0,
          communityPickPercentage: null,
          animationId: "miss_hit_the_woodwork",
          timedOut: false,
          evaluatedAtIso: "2026-12-25T12:00:00.000Z",
        },
        nowMs: 6_000 + i * 10_000,
        rng: () => 0.1,
      });
      state = matchReducer(state, { type: "ADVANCE_PROMPT", nowMs: 8_000 + i * 10_000 });
    }
    expect(state.summary?.krillCoinsDailyBonus).toBe(80);
    expect(state.summary?.krillCoinsEarned).toBe(100);

    // LocalMatchRepository check: quit after 1 wrong answer -> 0 coins
    const mem = new Map<string, string>();
    const localRepo = createLocalMatchRepository(undefined, {
      getItem: (k) => mem.get(k) ?? null,
      setItem: (k, v) => { mem.set(k, v); },
      removeItem: (k) => { mem.delete(k); },
    });
    const localMatch = await localRepo.createMatch({ mode: "casual", theme: "matchday", equippedSkinId: epicSkin.id });
    await localRepo.recordAnswerResult(localMatch.matchId, {
      promptId: localMatch.prompts[0]!.id,
      promptIndex: 0,
      isCorrect: false,
      normalizedInput: "wrong",
      matchedCanonicalName: null,
      outcome: "miss",
      basePoints: 0,
      skinBonusPoints: 0,
      totalPoints: 0,
      communityPickPercentage: null,
      animationId: "miss_hit_the_woodwork",
      timedOut: false,
      evaluatedAtIso: localMatch.startedAtIso,
    });
    const localSummary = await localRepo.completeMatch(localMatch.matchId, { forfeit: true });
    expect(localSummary.krillCoinsEarned).toBe(0);
    expect(localSummary.krillCoinsDailyBonus).toBeUndefined();
  });
});
