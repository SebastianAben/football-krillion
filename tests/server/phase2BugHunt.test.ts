// @vitest-environment node
/** Regressions from the Phase 2 bug hunt (26 Dec 2026): coins and pulls that got lost or paid twice. */
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET as getWalletRoute } from "@/app/api/wallet/route";
import type { GameMode } from "@/contracts/game";
import { SKIN_ROSTER } from "@/repositories/local/skinRoster";
import {
  createLocalServerStore, createServerTriviaService, getServerTriviaService, loadCuratedDataset, setServerTriviaServiceForTesting,
} from "@/server/trivia";
import { createLocalWalletStore, createWalletService, setServerWalletServiceForTesting } from "@/server/wallet";

const dataset = loadCuratedDataset();
const clientId = randomUUID();
const dirs: string[] = [];
afterEach(() => {
  vi.useRealTimers();
  setServerTriviaServiceForTesting(undefined);
  setServerWalletServiceForTesting(undefined);
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

const pullOnce = () => ({ bannerId: "all-star-mix", count: 1 as const, payWith: "krill_coins" as const, requestId: randomUUID() });

/** A server on files, that can be started again. */
function server() {
  const dir = mkdtempSync(join(tmpdir(), "fk-phase2-"));
  dirs.push(dir);
  const matchFile = join(dir, "local-state.json");
  const clock = { now: Date.parse("2026-12-26T07:00:00Z") };
  const start = (stopAfterPayment = false) => {
    const wallet = createWalletService({ store: createLocalWalletStore({ persistFilePath: join(dir, "wallets.json") }) });
    const store = createLocalServerStore({ persistFilePath: matchFile });
    const service = createServerTriviaService({
      dataset, wallet, now: () => clock.now,
      store: { ...store, clearMatchCoinsPending: (id) => { if (stopAfterPayment) throw new Error("stopped"); store.clearMatchCoinsPending(id); } },
    });
    return { wallet, store, service };
  };
  type Server = ReturnType<typeof start>;
  const play = ({ service, store }: Server, matchId: string, until = 7) => {
    for (let i = store.getMatch(matchId)!.results.length; i < until; i += 1) {
      if (i > store.getMatch(matchId)!.currentPromptIndex) service.advancePrompt(matchId, clientId);
      const match = store.getMatch(matchId)!;
      clock.now = match.previewEndsAtMs;
      const prompt = dataset.prompts.find((p) => p.id === match.promptIds[i])!;
      const rawInput = prompt.answers.find((a) => a.rarityTier === "tap_in")!.canonicalName;
      service.evaluateAnswer(matchId, { promptId: prompt.id, rawInput }, clientId);
    }
  };
  const newMatch = ({ service }: Server, mode: GameMode) => service.createMatch({ mode, clientId }).matchId;
  return { matchFile, start, play, newMatch };
}
const coins = (s: { readonly wallet: { getWallet(id: string): { readonly krillCoins: number } } }) => s.wallet.getWallet(clientId).krillCoins;

describe("a completion request that got lost", () => {
  it("still pays a Daily with every prompt answered in full, even when it is closed as a forfeit", () => {
    const g = server();
    const s = g.start();
    const id = g.newMatch(s, "daily");
    g.play(s, id);
    expect(s.service.completeMatch(id, { forfeit: true }, clientId).summary.krillCoinsEarned).toBe(107);
    expect(coins(s)).toBe(407);
  });

  it("is settled once by the next wallet read, and never for a match that is still being played", async () => {
    const service = getServerTriviaService();
    const read = async () => {
      const response = await getWalletRoute(new NextRequest("http://local.invalid/api/wallet", { headers: { "x-fk-client-id": clientId } }));
      return (await response.json()).wallet.krillCoins as number;
    };
    vi.useFakeTimers({ toFake: ["Date"], now: Date.parse("2026-12-26T07:00:00Z") });
    const created = service.createMatch({ mode: "casual", clientId });
    const { matchId, prompts } = created;
    let { previewEndsAtIso } = created;
    for (let i = 0; i < 7; i += 1) {
      vi.setSystemTime(Date.parse(previewEndsAtIso));
      const answers = dataset.prompts.find((p) => p.id === prompts[i]!.id)!.answers;
      service.evaluateAnswer(matchId, { promptId: prompts[i]!.id, rawInput: answers.find((a) => a.rarityTier === "tap_in")!.canonicalName }, clientId);
      if (i < 6) {
        expect(await read()).toBe(300);
        ({ previewEndsAtIso } = service.advancePrompt(matchId, clientId));
      }
    }
    expect(await read()).toBe(327);
    expect(await read()).toBe(327);
    expect(service.completeMatch(matchId, {}, clientId).summary.krillCoinsEarned).toBe(27);
    expect(await read()).toBe(327);
  });

  it("settles a played Casual match with its real reward", () => {
    const g = server();
    const s = g.start();
    g.play(s, g.newMatch(s, "casual"));
    const again = g.start();
    again.service.settlePlayedMatches(clientId);
    again.service.settlePlayedMatches(clientId);
    expect(coins(again)).toBe(327);
  });
});

describe("a match left early", () => {
  it("pays its points once and stays out of the recent matches", () => {
    const g = server();
    const s = g.start();
    const id = g.newMatch(s, "casual");
    g.play(s, id, 2);
    expect(s.service.completeMatch(id, { forfeit: true }, clientId).summary.krillCoinsEarned).toBe(2);
    s.service.completeMatch(id, { forfeit: true }, clientId);
    expect(coins(s)).toBe(302);
    expect(s.service.listRecentMatches(5, clientId)).toEqual([]);
  });
});

describe("a server that stops at a bad moment", () => {
  it("does not reopen a Daily that was already paid", () => {
    const g = server();
    const s = g.start(true);
    const id = g.newMatch(s, "daily");
    g.play(s, id, 1);
    s.service.completeMatch(id, { forfeit: true }, clientId);
    const again = g.start();
    expect(again.service.getDailyStatus(clientId).attempt?.summary?.krillCoinsEarned).toBe(1);
    expect(coins(again)).toBe(301);
    expect(coins(again)).toBe(301);
  });

  it("pays one Daily a day even when the match file is lost", () => {
    const g = server();
    const s = g.start();
    const first = g.newMatch(s, "daily");
    g.play(s, first);
    s.service.completeMatch(first, {}, clientId);
    writeFileSync(g.matchFile, "{");
    const again = g.start();
    const second = g.newMatch(again, "daily");
    g.play(again, second);
    again.service.completeMatch(second, {}, clientId);
    expect(coins(again)).toBe(407);
  });
});

describe("pulls", () => {
  it("answers an old request again without spending, after many other pulls", () => {
    const wallet = createWalletService({ store: createLocalWalletStore({ persistFilePath: null }), randomInt: () => 0 });
    wallet.creditMatchCoins(clientId, "funds", 3000);
    const first = pullOnce();
    const { items } = wallet.pull(clientId, first);
    for (let i = 0; i < 25; i += 1) wallet.pull(clientId, pullOnce());
    const before = wallet.getWallet(clientId);
    expect(wallet.pull(clientId, first).items).toEqual(items);
    expect(wallet.getWallet(clientId)).toEqual(before);
  });

  it("keeps the coins once every skin is owned", () => {
    const store = createLocalWalletStore({ persistFilePath: null });
    const wallet = createWalletService({ store, randomInt: (_, max) => max - 1 });
    wallet.runDevAction(clientId, "add_coins");
    store.updateWallet(clientId, (w) => ({
      wallet: { ...w!, ownedSkinIds: SKIN_ROSTER.filter((s) => s.rarity !== "UR").map((s) => s.id) }, value: null,
    }));
    const last = pullOnce();
    expect(wallet.pull(clientId, last).wallet.ownedSkinIds).toHaveLength(SKIN_ROSTER.length);
    const { krillCoins } = wallet.getWallet(clientId);
    expect(() => wallet.pull(clientId, pullOnce())).toThrow(expect.objectContaining({ code: "COLLECTION_COMPLETE" }));
    expect(wallet.pull(clientId, last).items).toHaveLength(1);
    expect(wallet.getWallet(clientId).krillCoins).toBe(krillCoins);
  });
});
