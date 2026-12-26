"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent, type RefObject } from "react";
import { FastForward } from "lucide-react";
import { KrillIcon } from "@/components/shell/KrillIcon";
import { SKIN_RARITIES, type GachaPullItem, type SkinDefinition } from "@/contracts/skins";
import type { TunnelCue, TunnelScene } from "@/engine/tunnel/player";
import type { TunnelView } from "@/engine/tunnel/layout";
import { SKIN_RARITY_TOKENS, tintedChipBackground } from "@/ui/tokens";
import { CATEGORY_LABELS, amount } from "./gachaText";
import { ShirtThumbnail } from "./LockerRoomCanvas";
import { ShardIcon, ShardGoal } from "./GachaParts";
import { TunnelCanvas, type TunnelCanvasHandle } from "./TunnelCanvas";

export interface RevealItem extends Pick<GachaPullItem, "isNew" | "shardsAwarded"> {
  readonly skin: SkinDefinition;
}

export interface GachaRevealProps {
  readonly items: readonly RevealItem[];
  readonly winter: boolean;
  readonly reducedMotion: boolean;
  readonly quick: boolean;
  readonly dpr: number;
  readonly equippedSkinId: string;
  readonly goal: { readonly skin: SkinDefinition; readonly shards: number; readonly price: number } | null;
  /** Null for a skin bought with shards. */
  readonly again: { readonly label: string; readonly price: string; readonly disabled: boolean; readonly onPress: () => void } | null;
  readonly onEquip: (skin: SkinDefinition) => void;
  readonly onClose: () => void;
  /** Its selected tab gets the focus when the pressed button is gone or disabled. */
  readonly returnFocusRef: RefObject<HTMLElement | null>;
  readonly onCue: (cue: TunnelCue) => void;
  /** The card of a duplicate has come up. */
  readonly onShards: () => void;
}

/** A tap that skips must not also press the button that appears under it. */
const ARM_MS = 350;
/** The best new skin of a ×10 celebrates this long before the squad photo. */
const TEN_HOLD_MS = 1300;

const rank = (item: RevealItem) => SKIN_RARITIES.indexOf(item.skin.rarity) * 2 + (item.isNew ? 1 : 0);
const bestOf = (items: readonly RevealItem[]) =>
  items.reduce((best, item, i) => (rank(item) > rank(items[best]!) ? i : best), 0);

export function GachaReveal({
  items, winter, reducedMotion, quick, dpr, equippedSkinId, goal, again, onEquip, onClose, returnFocusRef, onCue, onShards,
}: GachaRevealProps) {
  const single = items.length === 1;
  const rootRef = useRef<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const tunnelRef = useRef<TunnelCanvasHandle | null>(null);
  const holdRef = useRef(0);
  const best = useMemo(() => bestOf(items), [items]);

  const [step, setStep] = useState<"entrance" | "photo">(() => {
    const newcomers = items.filter((item) => item.isNew);
    return single || (newcomers.length > 0 && !reducedMotion) ? "entrance" : "photo";
  });
  const [star, setStar] = useState(best);
  const [replayed, setReplayed] = useState(0);
  const [settled, setSettled] = useState(false);
  const [armed, setArmed] = useState(false);

  const entrant = useMemo(() => {
    const newcomers = items.filter((item) => item.isNew);
    return single ? items[0]! : newcomers[bestOf(newcomers)] ?? items[best]!;
  }, [items, single, best]);

  const scene = useMemo<TunnelScene>(() => step === "entrance"
    ? { kind: "reveal", skin: entrant.skin, pace: quick && !entrant.isNew ? "quick" : "full" }
    // `replayed` makes a tap on the same card start its celebration again.
    : { kind: "photo", skins: items.map((item) => item.skin), star, walkOn: replayed === 0 },
  [step, entrant, quick, items, star, replayed]);

  const showResult = settled && (single || step === "photo");

  const handleSettled = useCallback(() => {
    if (single || step === "photo") {
      setSettled(true);
      return;
    }
    window.clearTimeout(holdRef.current);
    holdRef.current = window.setTimeout(() => setStep("photo"), TEN_HOLD_MS);
  }, [single, step]);
  useEffect(() => () => window.clearTimeout(holdRef.current), []);

  const openedAtRef = useRef(0);
  useEffect(() => {
    openedAtRef.current = performance.now();
  }, []);
  const skip = useCallback(() => {
    // The second tap of a double tap on Pull.
    if (performance.now() - openedAtRef.current < ARM_MS) return;
    if (single) {
      tunnelRef.current?.skip();
    } else {
      window.clearTimeout(holdRef.current);
      setStep("photo");
    }
  }, [single]);

  const shards = items.reduce((sum, item) => sum + item.shardsAwarded, 0);
  const onShardsRef = useRef(onShards);
  useEffect(() => {
    onShardsRef.current = onShards;
  }, [onShards]);
  useEffect(() => {
    if (!showResult) return;
    if (shards > 0) onShardsRef.current();
    const timer = window.setTimeout(() => setArmed(true), ARM_MS);
    return () => window.clearTimeout(timer);
  }, [showResult, shards]);
  // Only now: until it is armed the panel is inert and takes no focus.
  useEffect(() => {
    if (armed) panelRef.current?.querySelector<HTMLElement>("[data-first]")?.focus({ preventScroll: true });
  }, [armed]);

  // The page behind is out of reach while this is open.
  useEffect(() => {
    const page = returnFocusRef.current;
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    rootRef.current?.focus({ preventScroll: true });
    return () => {
      const usable = before?.isConnected && before !== document.body && !before.matches(":disabled");
      const target = usable ? before : page?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
      target?.focus({ preventScroll: true });
    };
  }, [returnFocusRef]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" || (!showResult && (event.key === " " || event.key === "Enter"))) {
        event.preventDefault();
        if (!showResult) skip();
        else if (armed) onClose();
        return;
      }
      if (event.key !== "Tab") return;
      const inside = Array.from(rootRef.current?.querySelectorAll<HTMLElement>("button:not(:disabled)") ?? [])
        .filter((element) => !element.closest("[inert]"));
      if (inside.length === 0) {
        event.preventDefault();
        return;
      }
      const at = inside.indexOf(document.activeElement as HTMLElement);
      if (event.shiftKey ? at <= 0 : at === inside.length - 1) {
        event.preventDefault();
        inside[event.shiftKey ? inside.length - 1 : 0]!.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [showResult, armed, skip, onClose]);

  const measureInset = useCallback((box: HTMLElement): TunnelView["inset"] => {
    const panel = panelRef.current?.getBoundingClientRect();
    if (!panel?.width || (!single && step === "entrance")) return undefined;
    const area = box.getBoundingClientRect();
    if (panel.left > area.left + area.width / 2) return { right: area.right - panel.left };
    const middle = area.left + area.width / 2;
    return panel.left < middle && panel.right > middle ? { bottom: area.bottom - panel.top } : undefined;
  }, [single, step]);

  const handleSurface = (event: MouseEvent) => {
    if (!showResult && !(event.target as HTMLElement).closest("button")) skip();
  };

  const result = single ? items[0]! : null;
  const newCount = items.filter((item) => item.isNew).length;
  const summary = result
    ? `${SKIN_RARITY_TOKENS[result.skin.rarity].name}: ${result.skin.name}. ${result.isNew ? "New skin." : `Duplicate, ${result.shardsAwarded} Jersey Shards.`}`
    : `${items.length} pulls: ${newCount === 0 ? "no new skins" : newCount === 1 ? "1 new skin" : `${newCount} new skins`}. ${shards} Jersey Shards.`;

  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-label="Gacha result"
      tabIndex={-1}
      className="reveal"
      data-testid="gacha-reveal"
      data-result={showResult || undefined}
      onClick={handleSurface}
    >
      <div className="reveal__view">
        <TunnelCanvas
          ref={tunnelRef}
          scene={scene}
          winter={winter}
          reducedMotion={reducedMotion}
          dpr={dpr}
          measureInset={measureInset}
          onCue={onCue}
          onSettled={handleSettled}
        />
      </div>

      {!showResult ? (
        <button type="button" onClick={skip} data-sfx="tap" className="reveal__skip tactile-press">
          Skip <FastForward className="h-4 w-4" aria-hidden="true" />
        </button>
      ) : null}

      {/* Laid out from the start, so the players already stand clear of it. */}
      <div
        ref={panelRef}
        className={single ? "reveal__card" : "reveal__ten"}
        data-shown={showResult}
        inert={!armed}
      >
        {result ? <SingleResult item={result} /> : (
          <TenResult
            items={items}
            title={summary.split(".")[0]!}
            shards={shards}
            star={star}
            dpr={dpr}
            onPick={(i) => {
              setStar(i);
              setReplayed((n) => n + 1);
            }}
          />
        )}
        {single && goal && shards > 0 ? <ShardGoal {...goal} dpr={null} /> : null}
        <div className="reveal__actions">
          {result?.isNew ? (
            <>
              <button
                type="button"
                data-first
                disabled={result.skin.id === equippedSkinId}
                onClick={() => {
                  onEquip(result.skin);
                  onClose();
                }}
                className="btn btn-primary"
              >
                <span className="btn-face">{result.skin.id === equippedSkinId ? "Equipped" : "Equip"}</span>
              </button>
              <button type="button" onClick={onClose} className="btn btn-secondary">
                <span className="btn-face">Done</span>
              </button>
            </>
          ) : (
            <>
              <button type="button" data-first onClick={onClose} className="btn btn-primary">
                <span className="btn-face">Done</span>
              </button>
              {again ? <AgainButton again={again} /> : null}
            </>
          )}
        </div>
        {result?.isNew && again ? (
          <button
            type="button"
            disabled={again.disabled}
            onClick={again.onPress}
            aria-label={`${again.label} for ${again.price}`}
            className="reveal__quiet tactile-press"
          >
            {again.label}
            <span className="tabular">{again.price}</span>
          </button>
        ) : null}
      </div>

      <p role="status" aria-live="polite" className="sr-only">{showResult ? summary : ""}</p>
    </div>
  );
}

function AgainButton({ again }: { readonly again: NonNullable<GachaRevealProps["again"]> }) {
  return (
    <button type="button" disabled={again.disabled} onClick={again.onPress} aria-label={`${again.label} for ${again.price}`} className="btn btn-secondary">
      <span className="btn-face gacha-two">
        {again.label}
        <small>{again.price.endsWith("coins") ? <KrillIcon className="h-3.5 w-3.5" /> : null}{again.price}</small>
      </span>
    </button>
  );
}

function SingleResult({ item: { skin, isNew, shardsAwarded } }: { readonly item: RevealItem }) {
  const rarity = SKIN_RARITY_TOKENS[skin.rarity];
  return (
    <>
      <div className="flex items-start justify-between gap-2">
        <p className="font-display text-display-2 leading-none uppercase" style={{ color: rarity.colorVar }}>
          <span aria-hidden="true">{rarity.glyph}</span> {rarity.name}
        </p>
        {isNew ? <span className="gacha-new">New</span> : <span className="gacha-shards">Duplicate <ShardIcon />+{shardsAwarded}</span>}
      </div>
      <p className="text-xl leading-tight font-bold text-fg">{skin.name}</p>
      <p className="text-sm text-fg-secondary">
        {isNew
          ? `${CATEGORY_LABELS[skin.category]}. In Casual: ${skin.casualBonuses.map((bonus) => bonus.description).join(" · ")}`
          : `You already own it, so it became ${shardsAwarded} Jersey Shards.`}
      </p>
    </>
  );
}

function TenResult({ items, title, shards, star, dpr, onPick }: {
  readonly items: readonly RevealItem[];
  readonly title: string;
  readonly shards: number;
  readonly star: number;
  readonly dpr: number;
  readonly onPick: (index: number) => void;
}) {
  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <p className="text-lg leading-tight font-bold text-fg">{title}</p>
        {shards > 0 ? <span className="gacha-shards"><ShardIcon />+{amount(shards)}</span> : null}
      </div>
      <div className="reveal__grid">
        {items.map(({ skin, isNew, shardsAwarded }, i) => {
          const rarity = SKIN_RARITY_TOKENS[skin.rarity];
          return (
            <button
              key={i}
              type="button"
              onClick={() => onPick(i)}
              aria-label={`${skin.name}, ${rarity.name}, ${isNew ? "new" : `duplicate, ${shardsAwarded} shards`}. Show in front`}
              aria-pressed={i === star}
              className="reveal__pick tactile-press"
              style={{ borderColor: rarity.colorVar, backgroundColor: tintedChipBackground(rarity.colorVar) }}
            >
              <ShirtThumbnail skin={skin} dpr={dpr} />
              <span className="font-display text-display-1 leading-none" style={{ color: rarity.colorVar }}>{rarity.glyph} {skin.rarity}</span>
              <span className="reveal__name">{skin.name.split(" #")[0]}</span>
              {isNew ? <span className="gacha-new">New</span> : <span className="gacha-shards"><ShardIcon />+{shardsAwarded}</span>}
            </button>
          );
        })}
      </div>
    </>
  );
}
