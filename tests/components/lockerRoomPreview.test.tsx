import { StrictMode, useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { LockerRoomPreview, type LockerFilter } from "@/components/tabs/LockerRoomPreview";
import type { SkinDefinition } from "@/contracts/skins";
import { SKIN_ROSTER as skins } from "@/repositories/local";

const engine = vi.hoisted(() => ({
  mount: vi.fn(),
  rooms: [] as {
    equip: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
    dispose: ReturnType<typeof vi.fn>;
  }[],
}));

vi.mock("@/engine/locker/player", () => ({ mountLocker: engine.mount }));

const [playmaker, bear, imp, wildcat] = skins as readonly [
  SkinDefinition, SkinDefinition, SkinDefinition, SkinDefinition,
];
const card = (skin: SkinDefinition) => screen.getByTestId(`skin-card-${skin.id}`);
const live = () => engine.rooms.at(-1)!;

const onSelect = vi.fn();
const onBack = vi.fn();
const onCelebrate = vi.fn();
const onOpenGacha = vi.fn();

function Harness({ theme = "matchday", reduced = false, owned = null }: {
  readonly theme?: "matchday" | "christmas";
  readonly reduced?: boolean;
  readonly owned?: readonly SkinDefinition[] | null;
}) {
  const [skin, setSkin] = useState<SkinDefinition>(playmaker);
  const [filter, setFilter] = useState<LockerFilter>("all");
  return (
    <>
      <button type="button" onClick={() => setSkin(imp)}>Imp from elsewhere</button>
      <LockerRoomPreview
        skins={skins}
        equippedSkin={skin}
        ownedSkinIds={owned && owned.map((s) => s.id)}
        onCelebrate={onCelebrate}
        onOpenGacha={onOpenGacha}
        filter={filter}
        onFilterChange={setFilter}
        onSelectSkin={(next) => { onSelect(next.id); setSkin(next); }}
        onBack={onBack}
        theme={theme}
        reducedMotion={reduced}
      />
    </>
  );
}

beforeEach(() => {
  engine.rooms.length = 0;
  engine.mount.mockReset().mockImplementation(() => {
    const room = { ready: Promise.resolve([]), equip: vi.fn(), update: vi.fn(), dispose: vi.fn() };
    engine.rooms.push(room);
    return room;
  });
  onSelect.mockClear();
  onCelebrate.mockClear();
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it("equips on tap, plays the change once and announces it once", () => {
  render(<Harness />);
  const status = screen.getByRole("status");
  expect(status.textContent).toBe("");
  expect(card(playmaker).getAttribute("aria-pressed")).toBe("true");
  expect(live().equip).not.toHaveBeenCalled();

  fireEvent.click(card(bear));
  expect(onSelect).toHaveBeenCalledWith(bear.id);
  expect(live().equip.mock.calls).toEqual([[bear.id]]);
  expect(card(bear).getAttribute("aria-pressed")).toBe("true");
  expect(card(playmaker).getAttribute("aria-pressed")).toBe("false");
  expect(screen.getAllByText("Equipped")).toHaveLength(1);
  expect(status.textContent).toBe("Bear #10 equipped");
  expect(screen.getByText(/In Casual: \+6% score/)).toBeTruthy();

  for (const skin of [imp, wildcat, bear, wildcat]) fireEvent.click(card(skin));
  expect(live().equip.mock.calls.flat()).toEqual([bear, imp, wildcat, bear, wildcat].map((s) => s.id));
  expect(engine.mount).toHaveBeenCalledTimes(1);
  expect(card(wildcat).className).toContain("rarity-ur-frame");
});

it("pats the chest when the equipped card is tapped again", () => {
  render(<Harness />);
  fireEvent.click(card(playmaker));
  expect(live().equip.mock.calls).toEqual([[playmaker.id]]);
  expect(screen.getByRole("status").textContent).toBe("");
});

it("shows a skin that was changed somewhere else", () => {
  render(<Harness />);
  fireEvent.click(screen.getByText("Imp from elsewhere"));
  expect(live().equip.mock.calls).toEqual([[imp.id]]);
  expect(screen.getByRole("status").textContent).toBe("Crimson Imp #7 equipped");
});

it("passes theme and motion changes to the same room", () => {
  const view = render(<Harness />);
  view.rerender(<Harness theme="christmas" />);
  expect(live().update).toHaveBeenLastCalledWith(expect.objectContaining({ theme: "christmas", reduced: false }));
  view.rerender(<Harness theme="christmas" reduced />);
  expect(live().update).toHaveBeenLastCalledWith(expect.objectContaining({ theme: "christmas", reduced: true }));
  expect(engine.mount).toHaveBeenCalledTimes(1);
});

it("disposes every room it mounts, also in StrictMode", () => {
  const view = render(<StrictMode><Harness /></StrictMode>);
  expect(engine.rooms).toHaveLength(2);
  expect(engine.rooms[0]!.dispose).toHaveBeenCalledTimes(1);
  fireEvent.click(card(bear));
  expect(engine.rooms[0]!.equip).not.toHaveBeenCalled();
  expect(live().equip.mock.calls).toEqual([[bear.id]]);
  view.unmount();
  expect(engine.rooms.map((room) => room.dispose.mock.calls.length)).toEqual([1, 1]);
});

it("keeps the cards working when the picture cannot start", () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  engine.mount.mockImplementation(() => { throw new Error("no canvas"); });
  render(<Harness />);
  expect(warn).toHaveBeenCalledTimes(1);
  fireEvent.click(card(bear));
  expect(card(bear).getAttribute("aria-pressed")).toBe("true");
  expect(screen.getByRole("status").textContent).toBe("Bear #10 equipped");
});

it("keeps the picture out of the accessibility tree and the product copy in place", () => {
  render(<Harness />);
  expect(screen.getByTestId("locker-room-canvas").getAttribute("aria-hidden")).toBe("true");
  expect(screen.getByRole("heading", { name: "Locker Room" })).toBeTruthy();
  expect(screen.getByText("In Daily and Ranked: cosmetic only")).toBeTruthy();
});

it("has its own way back to the main menu", () => {
  render(<Harness />);
  fireEvent.click(screen.getByRole("button", { name: "Back to main menu" }));
  expect(onBack).toHaveBeenCalledTimes(1);
});

it("tries a locked skin on without equipping it, and takes it off again", () => {
  render(<Harness owned={[playmaker, bear]} />);
  expect(card(imp).textContent).toContain("Not owned yet");
  fireEvent.click(card(imp));
  expect(onSelect).not.toHaveBeenCalled();
  expect(live().equip.mock.calls).toEqual([[imp.id]]);
  expect(screen.getByRole("status").textContent).toBe("Trying on Crimson Imp #7. Not yours yet.");
  // Playmaker is still the one that plays.
  expect(card(playmaker).textContent).toContain("Equipped");
  expect(screen.getByTestId("locker-info").textContent).toContain("1,000 shards");
  fireEvent.click(screen.getByText("Go to Gacha"));
  expect(onOpenGacha).toHaveBeenCalledTimes(1);

  fireEvent.click(card(playmaker));
  expect(live().equip.mock.calls.at(-1)).toEqual([playmaker.id]);
  expect(screen.getByTestId("locker-info").textContent).toContain("In Daily and Ranked: cosmetic only");
});

it("filters by category and counts what is owned", () => {
  render(<Harness owned={[playmaker, bear]} />);
  expect(screen.getByRole("button", { name: "All, 2 of 14 owned" }).getAttribute("aria-pressed")).toBe("true");
  fireEvent.click(screen.getByRole("button", { name: "Animals, 1 of 3 owned" }));
  const shown = screen.getAllByTestId(/^skin-card-/).map((element) => element.dataset.testid);
  expect(shown).toEqual(skins.filter((s) => s.category === "animal_jersey").map((s) => `skin-card-${s.id}`));
});

it("shows the celebration of the skin he wears, locked ones too", () => {
  render(<Harness owned={[playmaker]} />);
  fireEvent.click(card(wildcat));
  fireEvent.click(screen.getByRole("button", { name: "Watch the celebration: Paw Swipe" }));
  expect(onCelebrate).toHaveBeenCalledWith(wildcat);
});
