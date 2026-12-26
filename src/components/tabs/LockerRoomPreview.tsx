"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Lock, Play } from "lucide-react";
import type { ThemeId } from "@/contracts/game";
import { GACHA_ECONOMY } from "@/contracts/gacha";
import {
  SKIN_CATEGORIES,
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
import { CATEGORY_LABELS, amount, celebrationName } from "./gachaText";

export interface LockerRoomPreviewProps {
  readonly skins: readonly SkinDefinition[];
  readonly equippedSkin: SkinDefinition;
  /** Null while the wallet is unknown: nothing is locked, the server still checks. */
  readonly ownedSkinIds: readonly string[] | null;
  readonly onSelectSkin: (skin: SkinDefinition) => void;
  /** Plays the skin's own celebration on the pitch. */
  readonly onCelebrate: (skin: SkinDefinition) => void;
  readonly onOpenGacha: () => void;
  /** A skin that was tried on before a look at its celebration. */
  readonly initialTrySkinId?: string | null;
  readonly filter: LockerFilter;
  readonly onFilterChange: (filter: LockerFilter) => void;
  readonly onBack: () => void;
  readonly theme: ThemeId;
  /** System or in-app setting, already resolved by the shell. */
  readonly reducedMotion: boolean;
}

export type LockerFilter = "all" | SkinCategory;
const FILTER_LABELS: Readonly<Record<LockerFilter, string>> = {
  all: "All",
  direct_player: "Players",
  animal_jersey: "Animals",
  team_entity: "Clubs",
  mascot_player_jersey: "Crossover",
};

export function LockerRoomPreview({
  skins,
  equippedSkin,
  ownedSkinIds,
  onSelectSkin,
  onCelebrate,
  onOpenGacha,
  initialTrySkinId = null,
  filter,
  onFilterChange,
  onBack,
  theme,
  reducedMotion,
}: LockerRoomPreviewProps) {
  const roomRef = useRef<LockerRoomCanvasHandle | null>(null);
  const dpr = useDevicePixelRatio();
  const celebrateRef = useRef<HTMLButtonElement | null>(null);
  // Back from a celebration: the focus returns to the button that started it.
  const [cameBack] = useState(initialTrySkinId !== null);
  useEffect(() => {
    if (cameBack) celebrateRef.current?.focus({ preventScroll: true });
  }, [cameBack]);
  const [tryId, setTryId] = useState(initialTrySkinId);
  const owns = (skin: SkinDefinition) => ownedSkinIds === null || ownedSkinIds.includes(skin.id);
  /** A locked skin he wears in the room only. It stops being one the moment it is owned. */
  const trying = skins.find((skin) => skin.id === tryId && skin.id !== equippedSkin.id && !owns(skin)) ?? null;
  const worn = trying ?? equippedSkin;
  const casualBonuses = resolveEffectiveSkinBonuses("casual", worn);
  const celebration = celebrationName(worn);
  const inFilter = (id: LockerFilter) => (id === "all" ? skins : skins.filter((skin) => skin.category === id));

  // Say the new skin once per change, wherever the change came from, and nothing on arrival.
  const [announcedId, setAnnouncedId] = useState(equippedSkin.id);
  const [announcement, setAnnouncement] = useState("");
  if (announcedId !== equippedSkin.id) {
    setAnnouncedId(equippedSkin.id);
    setAnnouncement(`${equippedSkin.name} equipped`);
  }

  const handlePress = (skin: SkinDefinition) => {
    if (!owns(skin)) {
      if (skin.id === trying?.id) roomRef.current?.acknowledge();
      setTryId(skin.id);
      setAnnouncement(`Trying on ${skin.name}. Not yours yet.`);
      return;
    }
    if (skin.id === equippedSkin.id && !trying) roomRef.current?.acknowledge();
    setTryId(null);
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
          equippedId={worn.id}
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

        <div role="group" aria-label="Filter skins" className="locker__filters">
          {(["all", ...SKIN_CATEGORIES] as const).map((id) => {
            const group = inFilter(id);
            return (
              <button
                key={id}
                type="button"
                aria-pressed={filter === id}
                aria-label={ownedSkinIds ? `${FILTER_LABELS[id]}, ${group.filter(owns).length} of ${group.length} owned` : undefined}
                data-sfx="tap"
                onClick={(event) => {
                  onFilterChange(id);
                  event.currentTarget.scrollIntoView?.({ block: "nearest", inline: "nearest" });
                }}
                className="tactile-press"
              >
                {FILTER_LABELS[id]}
                {ownedSkinIds ? <small className="tabular">{group.filter(owns).length}/{group.length}</small> : null}
              </button>
            );
          })}
        </div>

        <div className="locker__list">
          <div className="locker__cards">
            {inFilter(filter).map((skin) => (
              <SkinCard
                key={skin.id}
                skin={skin}
                dpr={dpr}
                isEquipped={skin.id === equippedSkin.id}
                isLocked={!owns(skin)}
                isWorn={skin.id === worn.id}
                onPress={handlePress}
              />
            ))}
          </div>
        </div>

        <div className="locker__info" data-testid="locker-info">
          <p className="truncate text-sm font-bold text-fg">
            {trying ? `Trying on ${trying.name}` : worn.name}
          </p>
          <p className="locker__perk text-xs font-semibold text-emerald">
            In Casual:{" "}
            {casualBonuses.length > 0
              ? casualBonuses.map((b) => b.description).join(" · ")
              : "No bonus"}
          </p>
          <p className="text-xs text-fg-secondary">
            {trying
              ? `Not yours yet. In the Gacha, or ${amount(GACHA_ECONOMY.shopPrices[trying.rarity])} shards in the shop.`
              : "In Daily and Ranked: cosmetic only"}
          </p>
          {celebration || trying ? (
            <div className="locker__actions">
              {celebration ? (
                <button
                  ref={celebrateRef}
                  type="button"
                  onClick={() => onCelebrate(worn)}
                  aria-label={`Watch the celebration: ${celebration}`}
                  className="btn btn-secondary"
                >
                  <span className="btn-face"><Play className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />{celebration}</span>
                </button>
              ) : null}
              {trying ? (
                <button type="button" onClick={onOpenGacha} className="btn btn-primary">
                  <span className="btn-face">Go to Gacha</span>
                </button>
              ) : null}
            </div>
          ) : null}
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
  isLocked,
  isWorn,
  onPress,
}: {
  readonly skin: SkinDefinition;
  readonly dpr: number;
  readonly isEquipped: boolean;
  readonly isLocked: boolean;
  /** Equipped, or a locked one he tries on. */
  readonly isWorn: boolean;
  readonly onPress: (skin: SkinDefinition) => void;
}) {
  const rarity = SKIN_RARITY_TOKENS[skin.rarity];

  return (
    <button
      type="button"
      onClick={() => onPress(skin)}
      aria-pressed={isWorn}
      data-locked={isLocked || undefined}
      data-testid={`skin-card-${skin.id}`}
      className={`locker-card tactile-press ${
        isWorn && rarity.hasGradientFrame ? "rarity-ur-frame" : ""
      }`}
      style={
        isWorn && !rarity.hasGradientFrame
          ? { backgroundColor: rarity.colorVar }
          : undefined
      }
    >
      <span
        className="locker-card__face"
        style={
          isWorn
            ? { backgroundColor: tintedChipBackground(rarity.colorVar) }
            : undefined
        }
      >
        <span className="locker-card__peg">
          <ShirtThumbnail skin={skin} dpr={dpr} />
          {isEquipped ? <span className="locker-card__equipped">Equipped</span> : null}
          {isLocked ? <span className="locker-card__lock"><Lock className="h-3.5 w-3.5" aria-hidden="true" /></span> : null}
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
            {isLocked ? "Not owned yet" : CATEGORY_LABELS[skin.category]}
          </span>
        </span>
      </span>
    </button>
  );
}
