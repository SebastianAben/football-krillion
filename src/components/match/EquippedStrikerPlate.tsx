"use client";

import { ChevronRight } from "lucide-react";
import type { GameMode } from "@/contracts/game";
import type { SkinDefinition } from "@/contracts/skins";
import { SKIN_RARITY_TOKENS } from "@/ui/tokens";

export interface EquippedStrikerPlateProps {
  readonly skin: SkinDefinition | null;
  readonly mode: GameMode;
  readonly variant: "stage-left" | "panel";
  readonly maxWidthPx?: number;
  readonly onPress: () => void;
}

export function cleanFixtureSkinName(name: string): string {
  return name.replace(/\s*\(SYNTHETIC_FIXTURE\)\s*/g, "").trim();
}

export function EquippedStrikerPlate({
  skin,
  mode,
  onPress,
  variant,
  maxWidthPx,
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
    <div
      className={variant === "stage-left" ? "striker-plate--stage-left" : "mb-3"}
      style={{ maxWidth: maxWidthPx }}
    >
      <button
        type="button"
        onClick={onPress}
        aria-label={`Change striker. Equipped: ${cleanName}. ${modeLine}`}
        className="tactile-press notch-chip flex w-full min-h-11 max-w-full items-center gap-1.5 border border-line-strong px-2 py-1 text-left sm:gap-2 sm:px-2.5 sm:py-1.5"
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
          className="h-4 w-4 ml-auto shrink-0 text-fg-secondary"
          aria-hidden="true"
        />
      </button>
    </div>
  );
}
