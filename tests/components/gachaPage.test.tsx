import { useState } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GachaPage } from "@/components/tabs/GachaPage";
import type { GachaPullItem, SkinRarity } from "@/contracts/skins";
import type { WalletView } from "@/contracts/gacha";
import { ApiRequestError } from "@/repositories/api";
import { ALL_STAR_MIX, SKIN_ROSTER } from "@/repositories/local";
import { createMemoryWallet } from "../helpers/memoryWallet";

const tunnel = vi.hoisted(() => ({
  scenes: [] as { kind: string }[],
  settle: [] as (() => void)[],
  skip: vi.fn(),
}));
vi.mock("@/engine/tunnel/player", () => ({
  mountTunnel: (_canvas: unknown, first: { kind: string }, _options: unknown, callbacks: { onSettled?: () => void }) => {
    const show = (scene: { kind: string }) => {
      tunnel.scenes.push(scene);
      if (scene.kind !== "cast") tunnel.settle.push(() => callbacks.onSettled?.());
    };
    show(first);
    return { show, update: vi.fn(), dispose: vi.fn(), skip: tunnel.skip };
  },
}));

const item = (skinId: string, rarity: SkinRarity, isNew: boolean, shardsAwarded = 0): GachaPullItem =>
  ({ skinId, rarity, isNew, isDuplicate: !isNew, shardsAwarded, triggeredPity: "none" });
/** Longer than a double tap. */
const pause = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 370)));
const settle = () => act(() => tunnel.settle.splice(0).forEach((done) => done()));
const pullButton = (count: 1 | 10) => screen.getByRole("button", { name: new RegExp(`^Pull ×${count} for`) }) as HTMLButtonElement;

function setup(start: Partial<WalletView> = {}, props: Partial<Parameters<typeof GachaPage>[0]> = {}) {
  const memory = createMemoryWallet(start);
  const onEquip = vi.fn();
  const onShards = vi.fn();
  function Host() {
    const [wallet, setWallet] = useState<WalletView | null>(memory.current());
    const [goal, setGoal] = useState<string | null>(null);
    return (
      <GachaPage
        skins={SKIN_ROSTER} banner={ALL_STAR_MIX} wallet={wallet} walletRepo={memory.repo}
        onWalletChange={setWallet} onReloadWallet={async () => setWallet(await memory.repo.getWallet())}
        onEquip={onEquip} goalSkinId={goal} onSelectGoal={setGoal} quickReveal={false} onToggleQuickReveal={vi.fn()}
        theme="matchday" reducedMotion={false} onCue={vi.fn()} onShards={onShards} {...props}
      />
    );
  }
  render(<Host />);
  return { ...memory, onEquip, onShards };
}

beforeEach(() => {
  window.sessionStorage.clear();
  tunnel.scenes.length = 0;
  tunnel.settle.length = 0;
  tunnel.skip.mockClear();
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it("spends the ticket first, and never offers a pull the player cannot pay", () => {
  setup({ krillCoins: 300, gachaTickets: 1 });
  expect(pullButton(1).textContent).toContain("1 ticket");
  expect(pullButton(1).className).toContain("btn-primary");
  expect(pullButton(10).disabled).toBe(true);
  cleanup();
  setup({ krillCoins: 60, gachaTickets: 0 });
  expect(pullButton(1).disabled).toBe(true);
  expect(screen.getByText("40 more coins for a pull. Finish a match to earn some.")).toBeTruthy();
});

it("shows both promises, counting down to the next pull", () => {
  setup({ pityByBanner: { [ALL_STAR_MIX.id]: { pullsSinceLastEpicOrHigher: 9, pullsSinceLastLegendaryOrHigher: 22, totalPulls: 22 } } });
  expect(screen.getByTestId("promise-SR").textContent).toContain("next pull");
  expect(screen.getByTestId("promise-SSR").textContent).toContain("in 28 pulls or sooner");
});

it("reveals one new skin and equips it from the card", async () => {
  const { repo, change, onEquip } = setup();
  repo.pull.mockImplementation(async () => ({
    items: [item("skin-red-heron", "SSR", true)],
    wallet: change({ gachaTickets: 0, ownedSkinIds: ["skin-penguin", "skin-red-heron"] }),
  }));
  fireEvent.click(pullButton(1));
  const dialog = await screen.findByTestId("gacha-reveal");
  expect(tunnel.scenes.at(-1)).toMatchObject({ kind: "reveal", pace: "full" });
  expect(within(dialog).getByRole("status").textContent).toBe("");
  // The second tap of a double tap on Pull does nothing. A later tap skips; it does not press anything.
  fireEvent.click(dialog);
  expect(tunnel.skip).not.toHaveBeenCalled();
  await pause();
  fireEvent.click(dialog);
  expect(tunnel.skip).toHaveBeenCalledTimes(1);
  settle();
  expect(within(dialog).getByRole("status").textContent).toBe("Legendary: Red Heron #11. New skin.");
  await waitFor(() => expect(document.activeElement?.textContent).toBe("Equip"));
  fireEvent.click(screen.getByText("Equip"));
  expect(onEquip.mock.calls[0]![0].id).toBe("skin-red-heron");
  expect(screen.queryByTestId("gacha-reveal")).toBeNull();
});

it("shows all ten in one picture and adds up the shards", async () => {
  const { repo, change, onShards } = setup({ krillCoins: 1000, gachaTickets: 0 });
  const items = [item("skin-boxer-imp", "SR", true), ...Array.from({ length: 9 }, () => item("skin-penguin", "C", false, 10))];
  repo.pull.mockImplementation(async () => ({ items, wallet: change({ krillCoins: 0, jerseyShards: 90 }) }));
  fireEvent.click(pullButton(10));
  const dialog = await screen.findByTestId("gacha-reveal");
  expect(tunnel.scenes.at(-1)).toMatchObject({ kind: "reveal", skin: { id: "skin-boxer-imp" } });
  await pause();
  fireEvent.click(within(dialog).getByRole("button", { name: /Skip/ }));
  expect(tunnel.scenes.at(-1)).toMatchObject({ kind: "photo", star: 0 });
  settle();
  expect(within(dialog).getByRole("status").textContent).toBe("10 pulls: 1 new skin. 90 Jersey Shards.");
  expect(onShards).toHaveBeenCalledTimes(1);
  expect(within(dialog).getAllByRole("button", { name: /Show in front/, hidden: true })).toHaveLength(10);
});

it("repeats a pull without an answer under the same id, and a refused one under a new id", async () => {
  const { repo } = setup();
  const ids = () => repo.pull.mock.calls.map(([request]) => request.requestId);
  repo.pull.mockRejectedValueOnce(new ApiRequestError(0, "REQUEST_TIMEOUT", "slow"));
  fireEvent.click(pullButton(1));
  expect((await screen.findByRole("alert")).textContent).toContain("you never pay twice");
  repo.pull.mockRejectedValueOnce(new ApiRequestError(409, "NOT_ENOUGH_TICKETS", "no"));
  await waitFor(() => expect(pullButton(1).disabled).toBe(false));
  fireEvent.click(pullButton(1));
  await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("Nothing was spent"));
  repo.pull.mockRejectedValueOnce(new ApiRequestError(409, "NOT_ENOUGH_TICKETS", "no"));
  await waitFor(() => expect(pullButton(1).disabled).toBe(false));
  fireEvent.click(pullButton(1));
  await waitFor(() => expect(repo.pull).toHaveBeenCalledTimes(3));
  expect(ids()[1]).toBe(ids()[0]);
  expect(ids()[2]).not.toBe(ids()[1]);
});

it("tries a lost ticket pull again as the same pull, though the ticket is gone and there are no coins", async () => {
  const { repo, change } = setup({ gachaTickets: 1, krillCoins: 0 });
  repo.pull.mockImplementationOnce(async () => {
    change({ gachaTickets: 0, jerseyShards: 10 });
    throw new ApiRequestError(0, "NETWORK", "lost");
  });
  repo.pull.mockImplementationOnce(async () => ({ items: [item("skin-penguin", "C", false, 10)], wallet: change({}) }));
  fireEvent.click(pullButton(1));
  await screen.findByRole("alert");
  await waitFor(() => expect(pullButton(1).disabled).toBe(false));
  expect(pullButton(1).textContent).toContain("1 ticket");
  fireEvent.click(pullButton(1));
  await screen.findByTestId("gacha-reveal");
  expect(repo.pull.mock.calls[1]).toEqual(repo.pull.mock.calls[0]);
  expect(pullButton(1).disabled).toBe(true);
});

it("shows a pull that was answered after the player left the page", async () => {
  const first = setup();
  let answer = () => {};
  const response = { items: [item("skin-red-heron", "SSR", true)], wallet: first.current() };
  first.repo.pull.mockImplementation(() => new Promise((resolve) => { answer = () => resolve(response); }));
  fireEvent.click(pullButton(1));
  cleanup();
  await act(async () => answer());
  first.repo.pull.mockResolvedValue(response);
  setup({}, { walletRepo: first.repo });
  await screen.findByTestId("gacha-reveal");
  expect(first.repo.pull.mock.calls[1]).toEqual(first.repo.pull.mock.calls[0]);
  cleanup();
  const later = setup();
  expect(later.repo.pull).not.toHaveBeenCalled();
});

it("asks before it spends shards, and keeps the goal the player picks", async () => {
  const { repo, change } = setup({ jerseyShards: 100 });
  repo.buyWithShards.mockImplementation(async ({ skinId }) => change({ jerseyShards: 20, ownedSkinIds: ["skin-penguin", skinId] }));
  fireEvent.click(screen.getByRole("tab", { name: "Shard Shop" }));
  fireEvent.click(screen.getByRole("button", { name: "Save for Samba Star #10" }));
  expect((screen.getByRole("button", { name: "Buy Samba Star #10 for 400 shards" }) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Buy Gorilla #9 for 80 shards" }));
  // A double tap does not confirm.
  fireEvent.click(screen.getByRole("button", { name: "Confirm: buy Gorilla #9 for 80 shards" }));
  expect(repo.buyWithShards).not.toHaveBeenCalled();
  await pause();
  fireEvent.click(screen.getByRole("button", { name: "Confirm: buy Gorilla #9 for 80 shards" }));
  await screen.findByTestId("gacha-reveal");
  expect(repo.buyWithShards).toHaveBeenCalledTimes(1);
  settle();
  fireEvent.keyDown(document, { key: "Escape" });
  await waitFor(() => {
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByTestId("gacha-reveal")).toBeNull();
  });
  fireEvent.click(screen.getByRole("tab", { name: "Pull" }));
  expect(screen.getByTestId("shard-goal").textContent).toContain("Your goal: Samba Star #1020 of 400");
});

it("closes the pulls for a player who owns every skin", () => {
  setup({ ownedSkinIds: SKIN_ROSTER.map((skin) => skin.id), krillCoins: 5000 });
  expect(screen.getByTestId("gacha-complete").textContent).toContain("You own all 14 skins");
  expect(screen.queryByRole("button", { name: /^Pull ×/ })).toBeNull();
});

it("says so when the wallet cannot be reached, and tries again", async () => {
  const onReloadWallet = vi.fn(async () => { throw new Error("offline"); });
  setup({}, { wallet: null, onReloadWallet });
  fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
  expect(onReloadWallet).toHaveBeenCalledTimes(2);
});
