"use client";

import { ChevronRight } from "lucide-react";
import type { GameMode } from "@/contracts/game";
import type { SkinDefinition } from "@/contracts/skins";
import { SKIN_RARITY_TOKENS } from "@/ui/tokens";

export interface EquippedStrikerPlateProps {
  readonly skin: SkinDefinition | null;
  readonly mode: GameMode;
  readonly onPress: () => void;
}

export function cleanFixtureSkinName(name: string): string {
  return name.replace(/\s*\(SYNTHETIC_FIXTURE\)\s*/g, "").trim();
}

export function EquippedStrikerPlate({
  skin,
  mode,
  onPress,
}: EquippedStrikerPlateProps) {
  const rarity = skin ? SKIN_RARITY_TOKENS[skin.rarity] : null;
  const cleanName = skin ? cleanFixtureSkinName(skin.name) : "No striker equipped";
  const scoreBonus =
    skin?.casualBonuses.find((b) => b.type === "score_percent")?.value ?? 0;

  let modeLine = "No skin bonus in Daily";
  let modeLineClass = "text-fg-muted";
  if (mode === "casual") {
    modeLine =
      skin && scoreBonus > 0
        ? `Skin bonus +${scoreBonus}%`
        : "Equip a skin to earn a bonus";
    modeLineClass = skin && scoreBonus > 0 ? "text-emerald" : "text-fg-muted";
  } else if (mode === "ranked") {
    modeLine = "Cosmetic only · no bonus in Ranked";
    modeLineClass = "text-fg-secondary";
  }

  return (
    // The back-view striker stands at the horizontal centre of the stage, so the
    // plate is capped to the left half (minus a gutter) to never cover the sprite.
    // On phones it collapses to a single compact line; the mode/bonus line is
    // already repeated on the mode cards below the stage.
    <div className="pointer-events-auto absolute bottom-1.5 left-1.5 max-w-[calc(50%-36px)] sm:bottom-2 sm:left-2 sm:max-w-[calc(50%-48px)]">
      <button
        type="button"
        onClick={onPress}
        aria-label={`Change striker. Equipped: ${cleanName}. ${modeLine}`}
        className="tactile-press notch-chip flex min-h-11 max-w-full items-center gap-1.5 border border-line-strong px-2 py-1 text-left sm:gap-2 sm:px-2.5 sm:py-1.5"
        style={{ backgroundColor: "var(--fk-scrim)" }}
      >
        <div className="min-w-0">
          <div className="flex min-w-0 items-center gap-1.5">
            {rarity && skin ? (
              <span
                className="shrink-0 font-display text-display-1 leading-none"
                style={{ color: rarity.colorVar }}
              >
                {rarity.glyph} {skin.rarity}
              </span>
            ) : null}
            <span className="truncate text-sm font-semibold text-fg">
              {cleanName}
            </span>
            {skin?.isSyntheticFixture ? (
              <span className="notch-chip hidden shrink-0 border border-line-strong bg-raised px-1 text-[10px] font-semibold text-fg-secondary uppercase sm:inline">
                Sample
              </span>
            ) : null}
          </div>
          <p
            className={`hidden truncate text-xs font-medium sm:block ${modeLineClass}`}
          >
            {modeLine}
          </p>
        </div>
        <ChevronRight
          className="h-4 w-4 shrink-0 text-fg-secondary"
          aria-hidden="true"
        />
      </button>
    </div>
  );
}
