"use client";

import { useRef, useState } from "react";
import { ArrowLeft } from "lucide-react";
import type { ThemeId } from "@/contracts/game";
import {
  resolveEffectiveSkinBonuses,
  type SkinCategory,
  type SkinDefinition,
} from "@/contracts/skins";
import { SKIN_RARITY_TOKENS, tintedChipBackground } from "@/ui/tokens";
import {
  LockerRoomCanvas,
  ShirtThumbnail,
  useDevicePixelRatio,
  type LockerRoomCanvasHandle,
} from "./LockerRoomCanvas";

export interface LockerRoomPreviewProps {
  readonly skins: readonly SkinDefinition[];
  readonly equippedSkin: SkinDefinition;
  readonly onSelectSkin: (skin: SkinDefinition) => void;
  readonly onBack: () => void;
  readonly theme: ThemeId;
  /** System or in-app setting, already resolved by the shell. */
  readonly reducedMotion: boolean;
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
  onBack,
  theme,
  reducedMotion,
}: LockerRoomPreviewProps) {
  const roomRef = useRef<LockerRoomCanvasHandle | null>(null);
  const dpr = useDevicePixelRatio();
  const casualBonuses = resolveEffectiveSkinBonuses("casual", equippedSkin);

  // Say the new skin once per change, wherever the change came from, and nothing on arrival.
  const [announcedId, setAnnouncedId] = useState(equippedSkin.id);
  const [announcement, setAnnouncement] = useState("");
  if (announcedId !== equippedSkin.id) {
    setAnnouncedId(equippedSkin.id);
    setAnnouncement(`${equippedSkin.name} equipped`);
  }

  const handlePress = (skin: SkinDefinition) => {
    if (skin.id === equippedSkin.id) roomRef.current?.acknowledge();
    onSelectSkin(skin);
  };

  return (
    <section className="locker" aria-labelledby="locker-room-title">
      <button
        type="button"
        onClick={onBack}
        aria-label="Back to main menu"
        data-sfx="tap"
        data-testid="locker-back"
        className="locker__back tactile-press inline-flex h-11 items-center gap-1.5 rounded-control border border-line-strong bg-raised px-3 text-sm font-semibold text-fg"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back
      </button>

      <div className="locker__room">
        <LockerRoomCanvas
          ref={roomRef}
          skins={skins}
          equippedId={equippedSkin.id}
          theme={theme}
          reducedMotion={reducedMotion}
          dpr={dpr}
        />
      </div>

      <div className="locker__side">
        <div className="locker__head">
          <h2
            id="locker-room-title"
            className="locker__title font-display text-display-1 leading-none text-gold uppercase"
          >
            Locker Room
          </h2>
        </div>

        <div className="locker__list">
          <div className="locker__cards">
            {skins.map((skin) => (
              <SkinCard
                key={skin.id}
                skin={skin}
                dpr={dpr}
                isEquipped={skin.id === equippedSkin.id}
                onPress={handlePress}
              />
            ))}
          </div>
          <p className="text-xs text-fg-muted">Category filters arrive in PB08.</p>
        </div>

        <div className="space-y-0.5 rounded-control border border-line bg-raised px-3 py-1.5 text-xs">
          <p className="locker__perk font-semibold text-emerald">
            In Casual:{" "}
            {casualBonuses.length > 0
              ? casualBonuses.map((b) => b.description).join(" · ")
              : "No bonus"}
          </p>
          <p className="text-fg-secondary">In Daily and Ranked: cosmetic only</p>
        </div>
      </div>

      <p role="status" aria-live="polite" className="sr-only">
        {announcement}
      </p>
    </section>
  );
}

function SkinCard({
  skin,
  dpr,
  isEquipped,
  onPress,
}: {
  readonly skin: SkinDefinition;
  readonly dpr: number;
  readonly isEquipped: boolean;
  readonly onPress: (skin: SkinDefinition) => void;
}) {
  const rarity = SKIN_RARITY_TOKENS[skin.rarity];

  return (
    <button
      type="button"
      onClick={() => onPress(skin)}
      aria-pressed={isEquipped}
      data-testid={`skin-card-${skin.id}`}
      className={`locker-card tactile-press ${
        isEquipped && rarity.hasGradientFrame ? "rarity-ur-frame" : ""
      }`}
      style={
        isEquipped && !rarity.hasGradientFrame
          ? { backgroundColor: rarity.colorVar }
          : undefined
      }
    >
      <span
        className="locker-card__face"
        style={
          isEquipped
            ? { backgroundColor: tintedChipBackground(rarity.colorVar) }
            : undefined
        }
      >
        <span className="locker-card__peg">
          <ShirtThumbnail skin={skin} dpr={dpr} />
          {isEquipped ? <span className="locker-card__equipped">Equipped</span> : null}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="flex items-center justify-between gap-1">
            <span
              className="font-display text-display-1 leading-none whitespace-nowrap"
              style={{ color: rarity.colorVar }}
            >
              <span aria-hidden="true">{rarity.glyph}</span> {skin.rarity}
            </span>
            <span className="tabular text-xs font-bold text-fg-secondary">
              #{skin.rig.jerseyNumber ?? "—"}
            </span>
          </span>
          <span className="line-clamp-2 text-sm leading-tight font-semibold text-fg">
            {skin.name}
          </span>
          <span className="line-clamp-2 text-xs leading-tight text-fg-muted">
            {CATEGORY_LABELS[skin.category]}
          </span>
        </span>
      </span>
    </button>
  );
}
