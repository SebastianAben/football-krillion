"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, Play, Target, Ticket } from "lucide-react";
import { KrillIcon } from "@/components/shell/KrillIcon";
import {
  EFFECTIVE_DROP_RATES,
  GACHA_ECONOMY,
  type GachaPayment,
  type GachaPullRequest,
  type GachaPullResponse,
  type WalletRepository,
  type WalletView,
} from "@/contracts/gacha";
import {
  GACHA_PITY_CONFIG,
  SKIN_RARITIES,
  SKIN_RARITY_DROP_RATES,
  type GachaBanner,
  type SkinDefinition,
} from "@/contracts/skins";
import type { ThemeId } from "@/contracts/game";
import type { TunnelView } from "@/engine/tunnel/layout";
import type { TunnelCue, TunnelScene } from "@/engine/tunnel/player";
import { ApiRequestError } from "@/repositories/api/apiClient";
import { SKIN_RARITY_TOKENS } from "@/ui/tokens";
import { MeterBar, ShardGoal, ShardIcon } from "./GachaParts";
import { GachaReveal, type RevealItem } from "./GachaReveal";
import { NO_PULLS, amount, celebrationName, createRequestId, pullsLeft } from "./gachaText";
import { ShirtThumbnail, useDevicePixelRatio } from "./LockerRoomCanvas";
import { readOpenPull, writeOpenPull, type OpenPull } from "./openPull";
import { TunnelCanvas } from "./TunnelCanvas";

export interface GachaPageProps {
  readonly skins: readonly SkinDefinition[];
  readonly banner: GachaBanner;
  /** Null until the server has answered for the first time. */
  readonly wallet: WalletView | null;
  readonly walletRepo: WalletRepository;
  readonly onWalletChange: (wallet: WalletView) => void;
  readonly onReloadWallet: () => Promise<void>;
  readonly onEquip: (skin: SkinDefinition) => void;
  readonly goalSkinId: string | null;
  readonly onSelectGoal: (skinId: string | null) => void;
  readonly quickReveal: boolean;
  readonly onToggleQuickReveal: () => void;
  readonly theme: ThemeId;
  readonly reducedMotion: boolean;
  readonly onCue: (cue: TunnelCue) => void;
  readonly onShards: () => void;
}

type TabId = "pull" | "shop" | "rates";
const TABS: readonly { readonly id: TabId; readonly label: string }[] = [
  { id: "pull", label: "Pull" },
  { id: "shop", label: "Shard Shop" },
  { id: "rates", label: "Rates" },
];
/** A trio stays long enough to watch the middle one celebrate and to read the name. */
const TRIO_MS = 6500;

const DOUBLE_TAP_MS = 350;

const priceOf = (skin: SkinDefinition) => GACHA_ECONOMY.shopPrices[skin.rarity];
const plural = (n: number, one: string) => `${amount(n)} ${one}${n === 1 ? "" : "s"}`;

/** What the player reads when the server refuses or does not answer. */
function describeFailure(error: unknown): { readonly text: string; readonly keepRequest: boolean } {
  if (error instanceof ApiRequestError && error.status > 0 && error.status < 500) {
    if (error.code === "WALLET_BUSY") return { text: "The club office is busy. Nothing was spent. Try again.", keepRequest: true };
    return { text: "That did not go through. Nothing was spent.", keepRequest: false };
  }
  if (error instanceof ApiRequestError && error.code === "WALLET_UNAVAILABLE") {
    return { text: "The Gacha is closed for a moment. Nothing was spent.", keepRequest: true };
  }
  return { text: "No answer from the server. Try again: you never pay twice for one pull.", keepRequest: true };
}

export function GachaPage({
  skins, banner, wallet, walletRepo, onWalletChange, onReloadWallet, onEquip, goalSkinId, onSelectGoal,
  quickReveal, onToggleQuickReveal, theme, reducedMotion, onCue, onShards,
}: GachaPageProps) {
  const dpr = useDevicePixelRatio();
  const pageRef = useRef<HTMLElement | null>(null);
  const sideRef = useRef<HTMLDivElement | null>(null);
  const whoRef = useRef<HTMLDivElement | null>(null);
  const [tab, setTab] = useState<TabId>("pull");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [reveal, setReveal] = useState<{
    readonly key: number;
    readonly items: readonly RevealItem[];
    readonly pulled: 1 | 10 | null;
    readonly host: Element;
  } | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  /** A purchase without an answer keeps its id, so trying again cannot be paid twice. */
  const openPurchase = useRef<{ readonly skinId: string; readonly id: string } | null>(null);
  const [openPull, setOpenPull] = useState(readOpenPull);
  const sendingRef = useRef(false);
  const mountedRef = useRef(false);
  const confirmAtRef = useRef(0);

  const byId = useMemo(() => new Map(skins.map((skin) => [skin.id, skin])), [skins]);
  const owned = useMemo(() => new Set(wallet?.ownedSkinIds), [wallet]);
  const missing = useMemo(() => skins
    .filter((skin) => !owned.has(skin.id))
    .sort((a, b) => priceOf(a) - priceOf(b)), [skins, owned]);
  const complete = wallet !== null && missing.length === 0;
  const goal = missing.find((skin) => skin.id === goalSkinId) ?? null;
  const left = pullsLeft(wallet?.pityByBanner[banner.id] ?? NO_PULLS);

  const payFor = useCallback((count: 1 | 10): { readonly payWith: GachaPayment; readonly price: string; readonly short: number } => {
    const tickets = banner.costGachaTickets * count;
    // Trying again costs what the open pull cost, and may have been paid already.
    const open = openPull?.failed && openPull.request.count === count ? openPull.request.payWith : null;
    if (open === "krill_coins") return { payWith: open, price: `${amount(banner.costKrillCoins * count)} coins`, short: 0 };
    if (open || (wallet && wallet.gachaTickets >= tickets)) return { payWith: "gacha_tickets", price: plural(tickets, "ticket"), short: 0 };
    const coins = banner.costKrillCoins * count;
    return { payWith: "krill_coins", price: `${amount(coins)} coins`, short: Math.max(0, coins - (wallet?.krillCoins ?? 0)) };
  }, [banner, wallet, openPull]);

  async function send<T>(call: () => Promise<T>, onFailure: (keepRequest: boolean) => void): Promise<T | null> {
    if (sendingRef.current) return null;
    sendingRef.current = true;
    setBusy(true);
    setNotice(null);
    try {
      return await call();
    } catch (error) {
      const { text, keepRequest } = describeFailure(error);
      onFailure(keepRequest);
      setReveal(null);
      setNotice(text);
      // The balance on screen may be older than the server's.
      void onReloadWallet().catch(() => {});
      return null;
    } finally {
      sendingRef.current = false;
      setBusy(false);
    }
  }

  const show = (items: readonly RevealItem[], pulled: 1 | 10 | null) =>
    // Outside the page, which lies under the header. Inside the shell, whose buttons click.
    setReveal((last) => ({
      key: (last?.key ?? 0) + 1,
      items,
      pulled,
      host: pageRef.current?.closest("[data-shell-mode]") ?? document.body,
    }));

  const keepOpen = (next: OpenPull | null) => {
    writeOpenPull(next);
    setOpenPull(next);
  };
  const sendPull = async (request: GachaPullRequest) => {
    if (sendingRef.current) return;
    // The page may have opened again and had this answer already.
    const settle = (next: OpenPull | null) => {
      if (readOpenPull()?.request.requestId === request.requestId) keepOpen(next);
    };
    keepOpen({ request, failed: false });
    const answer: GachaPullResponse | null = await send(
      () => walletRepo.pull(request),
      (keepRequest) => settle(keepRequest ? { request, failed: true } : null)
    );
    if (!answer) return;
    onWalletChange(answer.wallet);
    // Nobody saw it: the page asks for the same answer when it opens again.
    if (!mountedRef.current) return;
    settle(null);
    const items = answer.items.flatMap(({ skinId, isNew, shardsAwarded }) => {
      const skin = byId.get(skinId);
      return skin ? [{ skin, isNew, shardsAwarded }] : [];
    });
    show(items, request.count);
  };
  // A pull that may have been paid goes first, whichever button is pressed.
  const pull = (count: 1 | 10) => sendPull(readOpenPull()?.request
    ?? { bannerId: banner.id, count, payWith: payFor(count).payWith, requestId: createRequestId() });
  const sendPullRef = useRef(sendPull);
  useEffect(() => {
    sendPullRef.current = sendPull;
  });
  useEffect(() => {
    mountedRef.current = true;
    const open = readOpenPull();
    if (open && !open.failed) void sendPullRef.current(open.request);
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const buy = async (skin: SkinDefinition) => {
    if (confirmId !== skin.id) {
      setConfirmId(skin.id);
      confirmAtRef.current = performance.now();
      return;
    }
    // The second tap of a double tap has not read "Buy?".
    if (performance.now() - confirmAtRef.current < DOUBLE_TAP_MS) return;
    setConfirmId(null);
    if (openPurchase.current?.skinId !== skin.id) openPurchase.current = { skinId: skin.id, id: createRequestId() };
    const requestId = openPurchase.current.id;
    const next = await send(() => walletRepo.buyWithShards({ skinId: skin.id, requestId }), (keepRequest) => {
      if (!keepRequest) openPurchase.current = null;
    });
    if (!next) return;
    openPurchase.current = null;
    onWalletChange(next);
    show([{ skin, isNew: true, shardsAwarded: 0 }], null);
  };

  // Every skin takes its turn in front, Commons too, in an order that mixes the rarities.
  const parade = useMemo(() => {
    const stride = skins.length % 5 === 0 ? 1 : 5;
    const start = Math.max(0, skins.findIndex((skin) => skin.id === GACHA_ECONOMY.starterSkinId));
    return skins.map((_, i) => skins[(start + i * stride) % skins.length]!);
  }, [skins]);
  const [turn, setTurn] = useState(0);
  const [replay, setReplay] = useState(0);
  const [handled, setHandled] = useState(false);
  useEffect(() => {
    if (handled || reducedMotion || reveal) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) setTurn((n) => n + 1);
    }, TRIO_MS);
    return () => window.clearInterval(timer);
  }, [handled, reducedMotion, reveal]);
  const at = (n: number) => parade[((n % parade.length) + parade.length) % parade.length]!;
  const star = at(turn);
  const scene = useMemo<TunnelScene>(() => {
    const pick = (n: number) => parade[((n % parade.length) + parade.length) % parade.length]!;
    return {
      kind: "cast",
      skins: [pick(turn - 1), pick(turn), pick(turn + 1)],
      sign: complete ? "FULL SQUAD" : banner.name.toUpperCase(),
      // A new object per replay starts the celebration again.
      celebrate: replay >= 0,
    };
  }, [parade, turn, replay, complete, banner.name]);
  const move = (by: number) => {
    setHandled(true);
    setTurn((n) => n + by);
  };

  const measureInset = useCallback((box: HTMLElement): TunnelView["inset"] => {
    const side = sideRef.current?.getBoundingClientRect();
    const area = box.getBoundingClientRect();
    const hud = pageRef.current ? parseFloat(getComputedStyle(pageRef.current).paddingTop) || 0 : 0;
    const overlaps = side !== undefined && side.left > area.left + area.width / 2 && side.left < area.right;
    const who = whoRef.current?.getBoundingClientRect();
    return {
      top: Math.max(0, hud - area.top),
      right: overlaps ? area.right - side.left : 0,
      bottom: who ? Math.max(0, area.bottom - who.top) : 0,
    };
  }, []);

  const one = payFor(1);
  const ten = payFor(10);
  const again = reveal?.pulled ? payFor(reveal.pulled) : null;
  const starRarity = SKIN_RARITY_TOKENS[star.rarity];
  const starMove = celebrationName(star);

  return (
    <section ref={pageRef} className="tunnel" aria-labelledby="gacha-title">
      <div className="tunnel__view">
        <TunnelCanvas
          scene={scene}
          winter={theme === "christmas"}
          reducedMotion={reducedMotion || reveal !== null}
          dpr={dpr}
          measureInset={measureInset}
        />
        <div ref={whoRef} className="tunnel__who">
          <button type="button" onClick={() => move(-1)} data-sfx="tap" aria-label="Previous skin" className="tactile-press">
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            data-sfx="tap"
            data-testid="featured-skin"
            aria-label={`${star.name}, ${starRarity.name}. ${starMove ? `Show ${starMove}` : "Show again"}`}
            onClick={() => {
              setHandled(true);
              setReplay((n) => n + 1);
            }}
            className="tunnel__star tactile-press"
          >
            <span className="font-display text-display-1 leading-none whitespace-nowrap" style={{ color: starRarity.colorVar }}>
              {starRarity.glyph} {star.rarity}
            </span>
            <span className="truncate">{star.name}</span>
            {starMove ? <span className="tunnel__move"><Play className="h-3.5 w-3.5" aria-hidden="true" />{starMove}</span> : null}
          </button>
          <button type="button" onClick={() => move(1)} data-sfx="tap" aria-label="Next skin" className="tactile-press">
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div ref={sideRef} className="tunnel__side">
        <h2 id="gacha-title" className="sr-only">Gacha</h2>
        <div role="tablist" aria-label="Gacha" className="tunnel__tabs">
          {TABS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              role="tab"
              id={`gacha-tab-${id}`}
              aria-selected={tab === id}
              aria-controls="gacha-panel"
              data-sfx="tap"
              onClick={() => {
                setTab(id);
                setConfirmId(null);
              }}
              className="tactile-press"
            >
              {label}
            </button>
          ))}
        </div>

        <div role="tabpanel" id="gacha-panel" aria-labelledby={`gacha-tab-${tab}`} className="tunnel__panel">
          {tab === "rates" ? <Rates /> : (
            <>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xl leading-tight font-bold text-fg">{tab === "pull" ? banner.name : "Shard Shop"}</p>
                  <p className="text-sm text-fg-secondary">
                    {tab === "shop" ? "Duplicates turn into shards. Pick the skin you want."
                      : `All ${skins.length} skins.${wallet ? ` You own ${owned.size}.` : ""}`}
                  </p>
                </div>
                <div className="flex shrink-0 gap-1.5">
                  {tab === "pull" ? (
                    <span className="gacha-chip text-gold" title="Gacha Tickets">
                      <Ticket className="h-4 w-4" aria-hidden="true" />
                      <span className="sr-only">Gacha Tickets: </span>{amount(wallet?.gachaTickets ?? 0)}
                    </span>
                  ) : null}
                  <span className="gacha-chip text-shard" title="Jersey Shards">
                    <ShardIcon /><span className="sr-only">Jersey Shards: </span>{amount(wallet?.jerseyShards ?? 0)}
                  </span>
                </div>
              </div>

              {notice ? <p role="alert" className="tunnel__notice">{notice}</p> : null}

              {!wallet ? (
                <WalletMissing onRetry={onReloadWallet} />
              ) : complete ? (
                <div className="tunnel__full" data-testid="gacha-complete">
                  <p className="text-lg font-bold text-gold">Full squad!</p>
                  <p className="text-sm text-fg-secondary">
                    You own all {skins.length} skins. Your coins and shards are saved for the next ones.
                  </p>
                </div>
              ) : tab === "pull" ? (
                <>
                  <PromiseMeter rarity="SR" pulls={left.epic} of={GACHA_PITY_CONFIG.epicGuaranteeThreshold} marks={10} />
                  <PromiseMeter rarity="SSR" pulls={left.legendary} of={GACHA_PITY_CONFIG.legendaryHardPityThreshold} marks={5} />
                  {goal ? (
                    <ShardGoal skin={goal} shards={wallet.jerseyShards} price={priceOf(goal)} dpr={dpr} />
                  ) : (
                    <button type="button" data-sfx="tap" onClick={() => setTab("shop")} className="tunnel__pick-goal tactile-press">
                      <Target className="h-4 w-4 shrink-0 text-shard" aria-hidden="true" />
                      Pick a skin to save shards for
                    </button>
                  )}
                  <div className="tunnel__pulls">
                    {([[1, one], [10, ten]] as const).map(([count, pay]) => (
                      <button
                        key={count}
                        type="button"
                        disabled={busy || pay.short > 0}
                        aria-label={`Pull ×${count} for ${pay.price}`}
                        aria-describedby={pay.short > 0 ? "gacha-short" : undefined}
                        onClick={() => void pull(count)}
                        // A free ticket comes first. Without one both buttons look the same.
                        className={`btn ${count === 10 && one.payWith === "gacha_tickets" && pay.payWith === "krill_coins" ? "btn-secondary" : "btn-primary"}`}
                      >
                        <span className="btn-face gacha-two">
                          Pull ×{count}
                          <small>
                            {pay.payWith === "krill_coins"
                              ? <KrillIcon className="h-3.5 w-3.5" />
                              : <Ticket className="h-3.5 w-3.5" aria-hidden="true" />}
                            {pay.price}
                          </small>
                        </span>
                      </button>
                    ))}
                  </div>
                  <p id="gacha-short" className="tunnel__hint">
                    {one.short > 0
                      ? `${plural(one.short, "more coin")} for a pull. Finish a match to earn some.`
                      : "Coins come from playing. Nothing here costs real money."}
                  </p>
                  <label className="tunnel__quick">
                    <input type="checkbox" checked={quickReveal} onChange={onToggleQuickReveal} />
                    Quick reveal for duplicates
                  </label>
                </>
              ) : (
                <ul className="shop" aria-label="Skins you do not own yet">
                  {missing.map((skin) => {
                    const rarity = SKIN_RARITY_TOKENS[skin.rarity];
                    const price = priceOf(skin);
                    const affordable = wallet.jerseyShards >= price;
                    const isGoal = skin.id === goal?.id;
                    return (
                      <li key={skin.id} className="shop__item">
                        <span className="shop__peg"><ShirtThumbnail skin={skin} dpr={dpr} /></span>
                        <div className="min-w-0 flex-1">
                          <p className="font-display text-display-1 leading-none" style={{ color: rarity.colorVar }}>{rarity.glyph} {skin.rarity}</p>
                          <p className="truncate text-sm font-semibold text-fg">{skin.name}</p>
                        </div>
                        <button
                          type="button"
                          data-sfx="tap"
                          aria-pressed={isGoal}
                          aria-label={`Save for ${skin.name}`}
                          title="Save for this skin"
                          onClick={() => onSelectGoal(isGoal ? null : skin.id)}
                          className="shop__goal tactile-press"
                        >
                          <Target className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          disabled={busy || !affordable}
                          aria-label={confirmId === skin.id ? `Confirm: buy ${skin.name} for ${price} shards` : `Buy ${skin.name} for ${price} shards`}
                          onClick={() => void buy(skin)}
                          className="shop__buy btn btn-primary"
                        >
                          <span className="btn-face tabular">
                            {confirmId === skin.id ? "Buy?" : <><ShardIcon />{amount(price)}</>}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
          )}
        </div>
      </div>

      {reveal && wallet ? createPortal(
        <GachaReveal
          key={reveal.key}
          items={reveal.items}
          winter={theme === "christmas"}
          reducedMotion={reducedMotion}
          quick={quickReveal}
          dpr={dpr}
          equippedSkinId={wallet.equippedSkinId}
          goal={goal ? { skin: goal, shards: wallet.jerseyShards, price: priceOf(goal) } : null}
          again={again && reveal.pulled && !complete ? {
            label: reveal.pulled === 10 ? "Pull ×10 again" : "Pull again",
            price: again.price,
            disabled: busy || again.short > 0,
            onPress: () => void pull(reveal.pulled!),
          } : null}
          onEquip={onEquip}
          onClose={() => setReveal(null)}
          returnFocusRef={sideRef}
          onCue={onCue}
          onShards={onShards}
        />,
        reveal.host
      ) : null}
    </section>
  );
}

function PromiseMeter({ rarity, pulls, of, marks }: {
  readonly rarity: "SR" | "SSR";
  readonly pulls: number;
  readonly of: number;
  readonly marks: number;
}) {
  const token = SKIN_RARITY_TOKENS[rarity];
  return (
    <div className="grid gap-1.5" data-testid={`promise-${rarity}`}>
      <p className="flex justify-between gap-2 text-sm font-semibold">
        <span style={{ color: token.colorVar }}>{token.glyph} {token.name} or better</span>
        <span className="tabular text-fg">{pulls === 1 ? "next pull" : `in ${pulls} pulls or sooner`}</span>
      </p>
      <MeterBar value={of - pulls + (pulls === 1 ? 1 : 0)} of={of} color={token.colorVar} marks={marks} />
    </div>
  );
}

function WalletMissing({ onRetry }: { readonly onRetry: () => Promise<void> }) {
  const [state, setState] = useState<"loading" | "failed">("loading");
  const retryRef = useRef(onRetry);
  useEffect(() => {
    retryRef.current = onRetry;
  }, [onRetry]);
  const load = useCallback(() => {
    setState("loading");
    retryRef.current().catch(() => setState("failed"));
  }, []);
  useEffect(() => {
    let live = true;
    retryRef.current().catch(() => {
      if (live) setState("failed");
    });
    return () => {
      live = false;
    };
  }, []);
  return state === "loading" ? (
    <p className="text-sm text-fg-secondary">Opening your wallet…</p>
  ) : (
    <div className="tunnel__full">
      <p className="text-sm text-fg">Your wallet is out of reach right now. Your skins and coins are safe on the server.</p>
      <button type="button" onClick={load} className="btn btn-secondary mt-2 w-full">
        <span className="btn-face h-11">Try again</span>
      </button>
    </div>
  );
}

const percent = (rate: number) => `${Number((rate * 100).toFixed(2))}%`;

function Rates() {
  return (
    <div className="grid gap-3 text-sm">
      <table className="rates">
        <thead>
          <tr><th scope="col">Rarity</th><th scope="col">Each pull</th><th scope="col">With promises</th></tr>
        </thead>
        <tbody>
          {SKIN_RARITIES.map((id) => {
            const rarity = SKIN_RARITY_TOKENS[id];
            return (
              <tr key={id}>
                <th scope="row" style={{ color: rarity.colorVar }}>{rarity.glyph} {rarity.name}</th>
                <td>{percent(SKIN_RARITY_DROP_RATES[id])}</td>
                <td>{percent(EFFECTIVE_DROP_RATES[id])}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <ul className="rates__notes">
        <li>Every skin of the same rarity has the same chance.</li>
        <li>10 pulls never pass without an Epic or better, and 50 never without a Legendary or better.</li>
        <li>That 50th pull gives a Legendary you do not own yet, while there is one.</li>
        <li>&ldquo;With promises&rdquo; is the average over many pulls.</li>
        <li>A duplicate becomes shards: 10 for Common, 20 Rare, 50 Epic, 120 Legendary, 250 Mythic.</li>
      </ul>
    </div>
  );
}
