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
    <div className="pointer-events-auto absolute bottom-2 left-2 max-w-[calc(100%-16px)]">
      <button
        type="button"
        onClick={onPress}
        aria-label="Change striker"
        className="tactile-press notch-chip flex min-h-11 items-center gap-2 border border-line-strong px-2.5 py-1.5 text-left"
        style={{ backgroundColor: "var(--fk-scrim)" }}
      >
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            {rarity && skin ? (
              <span
                className="font-display text-display-1 leading-none"
                style={{ color: rarity.colorVar }}
              >
                {rarity.glyph} {skin.rarity}
              </span>
            ) : null}
            <span className="truncate text-sm font-semibold text-fg">
              {cleanName}
            </span>
            {skin?.isSyntheticFixture ? (
              <span className="notch-chip border border-line-strong bg-raised px-1 text-[10px] font-semibold text-fg-secondary uppercase">
                Sample
              </span>
            ) : null}
          </div>
          <p className={`truncate text-xs font-medium ${modeLineClass}`}>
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
