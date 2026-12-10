"use client";

import {
  resolveEffectiveSkinBonuses,
  type SkinCategory,
  type SkinDefinition,
} from "@/contracts/skins";
import { cleanFixtureSkinName } from "@/components/match/EquippedStrikerPlate";
import { SKIN_RARITY_TOKENS, tintedChipBackground } from "@/ui/tokens";
import { RoadmapNote } from "./RoadmapNote";

export interface LockerRoomPreviewProps {
  readonly skins: readonly SkinDefinition[];
  readonly equippedSkin: SkinDefinition;
  readonly onSelectSkin: (skin: SkinDefinition) => void;
}

const CATEGORY_LABELS: Readonly<Record<SkinCategory, string>> = {
  direct_player: "Direct Player",
  animal_jersey: "Animal Jersey",
  team_entity: "Team Entity",
  mascot_player_jersey: "Mascot Crossover",
};

export function LockerRoomPreview({
  skins,
  equippedSkin,
  onSelectSkin,
}: LockerRoomPreviewProps) {
  const casualBonuses = resolveEffectiveSkinBonuses("casual", equippedSkin);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2 border-b border-line pb-2.5">
        <h2 className="font-display text-display-1 text-gold uppercase">
          Locker Room
        </h2>
        <span className="notch-chip border border-line-strong bg-raised px-2 py-0.5 text-xs font-semibold text-fg-secondary">
          Sample skins
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2">
        {skins.map((skin) => {
          const rarity = SKIN_RARITY_TOKENS[skin.rarity];
          const isEquipped = skin.id === equippedSkin.id;
          const cleanName = cleanFixtureSkinName(skin.name);

          return (
            <button
              key={skin.id}
              type="button"
              onClick={() => onSelectSkin(skin)}
              aria-pressed={isEquipped}
              data-testid={`skin-card-${skin.id}`}
              className={`tactile-press relative flex min-h-24 flex-col items-start justify-between rounded-control text-left ${
                rarity.hasGradientFrame && isEquipped
                  ? "rarity-ur-frame p-[2px]"
                  : "p-2.5"
              }`}
              style={
                rarity.hasGradientFrame && isEquipped
                  ? undefined
                  : {
                      borderWidth:
                        rarity.frameTreatment === "solid-1" ? "1px" : "2px",
                      borderStyle: "solid",
                      borderColor: isEquipped
                        ? rarity.colorVar
                        : "var(--fk-border-subtle)",
                      backgroundColor: isEquipped
                        ? tintedChipBackground(rarity.colorVar)
                        : "var(--fk-bg-raised)",
                    }
              }
            >
              <div
                className={`flex h-full w-full flex-col justify-between gap-1 rounded-[4px] ${
                  rarity.hasGradientFrame && isEquipped
                    ? "bg-raised p-2"
                    : ""
                }`}
              >
                <div className="flex w-full items-center justify-between gap-1">
                  <span
                    className="font-display text-display-1 leading-none"
                    style={{ color: rarity.colorVar }}
                  >
                    {rarity.glyph} {skin.rarity}
                  </span>
                  <span className="tabular text-xs font-bold text-fg-secondary">
                    #{skin.rig.jerseyNumber ?? "—"}
                  </span>
                </div>

                <div>
                  <p className="truncate text-sm font-semibold text-fg">
                    {cleanName}
                  </p>
                  <p className="text-xs text-fg-muted">
                    {CATEGORY_LABELS[skin.category]}
                  </p>
                </div>

                {isEquipped ? (
                  <span
                    className="notch-chip inline-flex self-start border px-1.5 py-0.5 text-[11px] font-semibold"
                    style={{
                      color: "var(--fk-emerald)",
                      borderColor: "var(--fk-emerald)",
                      backgroundColor: tintedChipBackground("var(--fk-emerald)"),
                    }}
                  >
                    Equipped
                  </span>
                ) : null}
              </div>
            </button>
          );
        })}
      </div>

      {/* Equipped Skin Perks Summary */}
      <div className="space-y-1 rounded-control border border-line bg-raised p-3 text-xs">
        <p className="font-semibold text-emerald">
          In Casual:{" "}
          {casualBonuses.length > 0
            ? casualBonuses.map((b) => b.description).join(" · ")
            : "No bonus"}
        </p>
        <p className="text-fg-secondary">
          In Daily and Ranked: cosmetic only
        </p>
      </div>

      <RoadmapNote text="Category filters, 96×128 portraits and animation previews arrive in PB08." />
    </div>
  );
}
