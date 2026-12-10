"use client";

import { useId } from "react";
import {
  GACHA_PITY_CONFIG,
  SKIN_RARITIES,
  SKIN_RARITY_DROP_RATES,
} from "@/contracts/skins";
import { SKIN_RARITY_TOKENS } from "@/ui/tokens";
import { RoadmapNote } from "./RoadmapNote";

export function GachaPreview() {
  const disabledReasonId = useId();

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2 border-b border-line pb-2.5">
        <h2 className="font-display text-display-1 text-gold uppercase">
          Gacha
        </h2>
        <span className="notch-chip border border-line-strong bg-raised px-2 py-0.5 text-xs font-semibold text-fg-secondary">
          Planned rates
        </span>
      </div>

      {/* Starter Mix Banner Card */}
      <div className="notch-panel space-y-2 border border-line-strong bg-raised p-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-base font-semibold text-fg">Starter Mix</p>
          <span className="notch-chip border border-line-strong bg-surface px-1.5 py-0.5 text-[10px] font-semibold text-fg-secondary uppercase">
            Sample
          </span>
        </div>
        <p className="text-xs text-fg-secondary">
          F2P banner powered by earned Krill Coins and Gacha Tickets.
        </p>

        {/* Pity Tracker */}
        <div className="space-y-1 border-t border-line pt-2 text-xs text-fg-secondary">
          <div className="flex items-center justify-between">
            <span>
              Epic or better within {GACHA_PITY_CONFIG.epicGuaranteeThreshold}{" "}
              pulls
            </span>
            <span className="tabular font-semibold text-fg">
              0/{GACHA_PITY_CONFIG.epicGuaranteeThreshold}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span>
              Legendary within {GACHA_PITY_CONFIG.legendaryHardPityThreshold}{" "}
              pulls
            </span>
            <span className="tabular font-semibold text-fg">
              0/{GACHA_PITY_CONFIG.legendaryHardPityThreshold}
            </span>
          </div>
        </div>
      </div>

      {/* Target Drop Rates */}
      <div className="space-y-1.5 rounded-control border border-line bg-raised p-3">
        <p className="text-xs font-semibold text-fg-secondary">
          Target drop rates (Planned rates)
        </p>
        <ul className="space-y-1 text-xs">
          {SKIN_RARITIES.map((rarity) => {
            const token = SKIN_RARITY_TOKENS[rarity];
            const pct = Math.round(SKIN_RARITY_DROP_RATES[rarity] * 100);
            return (
              <li
                key={rarity}
                className="flex items-center justify-between gap-2"
              >
                <span
                  className="font-semibold"
                  style={{ color: token.colorVar }}
                >
                  {token.glyph} {token.label}
                </span>
                <span className="tabular font-semibold text-fg">{pct}%</span>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Disabled Pull Buttons with explicit reason */}
      <div className="space-y-1.5">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled
            aria-disabled="true"
            aria-describedby={disabledReasonId}
            className="btn btn-primary h-12"
          >
            <span className="btn-face px-3 text-sm">Pull ×1</span>
          </button>
          <button
            type="button"
            disabled
            aria-disabled="true"
            aria-describedby={disabledReasonId}
            className="btn btn-primary h-12"
          >
            <span className="btn-face px-3 text-sm">Pull ×10</span>
          </button>
        </div>
        <p id={disabledReasonId} className="text-center text-xs text-fg-muted">
          Pulls open in PB08.
        </p>
      </div>

      <RoadmapNote text="Full Gacha with pity, duplicates to Jersey Shards and the Shard Shop arrives in PB08." />
    </div>
  );
}
