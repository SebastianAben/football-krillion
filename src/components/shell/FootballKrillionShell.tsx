"use client";

import {
  Gamepad2,
  Pause,
  Play,
  RotateCcw,
  Shirt,
  Snowflake,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  Wind,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  GAME_MODES,
  GOAL_ANIMATIONS,
  GOAL_TIERS,
  getAnimationsForOutcome,
  type GameMode,
  type GoalOutcome,
  type ThemeId,
} from "@/contracts/game";
import {
  isSkinBonusActive,
  resolveEffectiveSkinBonuses,
  type SkinCategory,
  type SkinDefinition,
} from "@/contracts/skins";
import {
  DEFAULT_STAGE_VIEWPORT_CONFIG,
  INITIAL_STAGE_STATE,
  type StageState,
} from "@/contracts/stage";
import {
  SYNTHETIC_FIXTURE_SKINS,
  createLocalUserPreferencesRepository,
} from "@/repositories/local";
import {
  computeIntegerStageFit,
  type StageFitResult,
} from "@/engine/stage/fitStage";
import {
  PixelStadiumStage,
  type PixelStadiumStageHandle,
  type StageOverlayBanner,
} from "@/components/stage/PixelStadiumStage";
import {
  resolveEffectiveReducedMotion,
  setClientMotionPreference,
  setClientTheme,
  type MotionPreference,
} from "@/ui/theme";
import {
  GOAL_OUTCOME_TOKENS,
  GOAL_TIER_TOKENS,
  SKIN_RARITY_TOKENS,
  tintedChipBackground,
} from "@/ui/tokens";
import { KrillIcon } from "./KrillIcon";

type NavTabId = "play" | "locker_room" | "gacha" | "leaderboard";

const NAV_TABS: readonly {
  readonly id: NavTabId;
  readonly label: string;
  readonly icon: typeof Gamepad2;
}[] = [
  { id: "play", label: "Play", icon: Gamepad2 },
  { id: "locker_room", label: "Locker Room", icon: Shirt },
  { id: "gacha", label: "Gacha", icon: Sparkles },
  { id: "leaderboard", label: "Leaderboard", icon: Trophy },
] as const;

const MODE_META: Readonly<
  Record<
    GameMode,
    {
      readonly chip: string;
      readonly title: string;
      readonly accentVar: string;
    }
  >
> = {
  daily: {
    chip: "DAILY",
    title: "Daily Challenge",
    accentVar: "var(--fk-gold)",
  },
  casual: {
    chip: "CASUAL",
    title: "Casual Mode",
    accentVar: "var(--fk-emerald)",
  },
  ranked: {
    chip: "RANKED",
    title: "Ranked Mode",
    accentVar: "var(--fk-tier-outside-box)",
  },
};

const CATEGORY_SHORT_LABELS: Readonly<Record<SkinCategory, string>> = {
  direct_player: "Direct Player",
  animal_jersey: "Animal Jersey",
  team_entity: "Team Entity",
  mascot_player_jersey: "Mascot Crossover",
};

const MOTION_CYCLE: readonly MotionPreference[] = ["system", "reduce", "full"];

const MOTION_LABELS: Readonly<Record<MotionPreference, string>> = {
  system: "System",
  reduce: "On",
  full: "Off",
};

export interface FootballKrillionShellProps {
  readonly initialTheme: ThemeId;
  readonly initialMotionPreference: MotionPreference;
}

function subscribeSystemReducedMotion(onStoreChange: () => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return () => {};
  }
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", onStoreChange);
  return () => mq.removeEventListener("change", onStoreChange);
}

function getSystemReducedMotionSnapshot(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function getSystemReducedMotionServerSnapshot(): boolean {
  return false;
}

function getScorePercentBonus(skin: SkinDefinition): number {
  const match = skin.casualBonuses.find((b) => b.type === "score_percent");
  return match?.value ?? 0;
}

export function FootballKrillionShell({
  initialTheme,
  initialMotionPreference,
}: FootballKrillionShellProps) {
  const stageRef = useRef<PixelStadiumStageHandle | null>(null);
  const prefsRepo = useMemo(() => createLocalUserPreferencesRepository(), []);
  const bannerTimerRef = useRef<number | null>(null);

  const [theme, setTheme] = useState<ThemeId>(initialTheme);
  const [motionPref, setMotionPref] = useState<MotionPreference>(
    initialMotionPreference
  );
  const systemPrefersReduced = useSyncExternalStore(
    subscribeSystemReducedMotion,
    getSystemReducedMotionSnapshot,
    getSystemReducedMotionServerSnapshot
  );
  const [isMuted, setIsMuted] = useState(false);

  const [activeTab, setActiveTab] = useState<NavTabId>("play");
  const [mode, setMode] = useState<GameMode>("casual");
  const [selectedSkinId, setSelectedSkinId] = useState<string>(
    SYNTHETIC_FIXTURE_SKINS[0]!.id
  );
  const [sandboxInput, setSandboxInput] = useState("");
  const [overlayBanner, setOverlayBanner] = useState<StageOverlayBanner | null>(
    null
  );

  const [stageState, setStageState] = useState<StageState>({
    ...INITIAL_STAGE_STATE,
    theme: initialTheme,
    equippedSkinId: SYNTHETIC_FIXTURE_SKINS[0]!.id,
  });
  const [fitResult, setFitResult] = useState<StageFitResult>(() =>
    computeIntegerStageFit(
      DEFAULT_STAGE_VIEWPORT_CONFIG.logicalWidth,
      DEFAULT_STAGE_VIEWPORT_CONFIG.logicalHeight,
      1
    )
  );

  const effectiveReducedMotion = resolveEffectiveReducedMotion(
    motionPref,
    systemPrefersReduced
  );

  const equippedSkin = useMemo(
    () =>
      SYNTHETIC_FIXTURE_SKINS.find((skin) => skin.id === selectedSkinId) ??
      SYNTHETIC_FIXTURE_SKINS[0]!,
    [selectedSkinId]
  );

  const effectiveBonuses = useMemo(
    () => resolveEffectiveSkinBonuses(mode, equippedSkin),
    [mode, equippedSkin]
  );

  // Hydrate persisted sound/skin preferences from local repository
  useEffect(() => {
    let cancelled = false;
    void prefsRepo.getPreferences().then((prefs) => {
      if (cancelled) {
        return;
      }
      setIsMuted(prefs.isMuted);
      if (
        prefs.equippedSkinId &&
        SYNTHETIC_FIXTURE_SKINS.some((s) => s.id === prefs.equippedSkinId)
      ) {
        setSelectedSkinId(prefs.equippedSkinId);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [prefsRepo]);

  // Clear banner timeout on unmount
  useEffect(() => {
    return () => {
      if (bannerTimerRef.current !== null) {
        window.clearTimeout(bannerTimerRef.current);
      }
    };
  }, []);

  const handleToggleTheme = useCallback(() => {
    const next: ThemeId = theme === "christmas" ? "matchday" : "christmas";
    setTheme(next);
    void setClientTheme(next, prefsRepo);
  }, [theme, prefsRepo]);

  const handleCycleMotion = useCallback(() => {
    const idx = MOTION_CYCLE.indexOf(motionPref);
    const next = MOTION_CYCLE[(idx + 1) % MOTION_CYCLE.length]!;
    setMotionPref(next);
    void setClientMotionPreference(next, systemPrefersReduced, prefsRepo);
  }, [motionPref, systemPrefersReduced, prefsRepo]);

  const handleToggleSound = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      void prefsRepo.savePreferences({ isMuted: next });
      return next;
    });
  }, [prefsRepo]);

  const handleSelectSkin = useCallback(
    (skin: SkinDefinition) => {
      setSelectedSkinId(skin.id);
      void prefsRepo.savePreferences({ equippedSkinId: skin.id });
    },
    [prefsRepo]
  );

  const handleTriggerPreview = useCallback(
    (outcome: GoalOutcome) => {
      const candidates = getAnimationsForOutcome(outcome);
      const chosen = candidates[0] ?? GOAL_ANIMATIONS.tap_in_back_post;
      const outcomeToken = GOAL_OUTCOME_TOKENS[outcome];
      const basePoints = outcomeToken.points;
      const skinBonusPoints =
        outcome !== "miss" && isSkinBonusActive(mode)
          ? Math.round((basePoints * getScorePercentBonus(equippedSkin)) / 100)
          : 0;

      stageRef.current?.dispatch({
        type: "PLAY_ANIMATION",
        animationId: chosen.id,
        outcome,
        pointsAwarded: basePoints,
        skinBonusPoints,
      });

      setOverlayBanner({
        outcome,
        bannerTitle: outcomeToken.label,
        animationLabel: chosen.label,
        basePoints,
        skinBonusPoints,
      });

      if (bannerTimerRef.current !== null) {
        window.clearTimeout(bannerTimerRef.current);
      }
      bannerTimerRef.current = window.setTimeout(() => {
        setOverlayBanner(null);
      }, 2200);
    },
    [equippedSkin, mode]
  );

  const handleTogglePause = useCallback(() => {
    stageRef.current?.dispatch({
      type: "SET_PAUSED",
      paused: !stageState.isPaused,
    });
  }, [stageState.isPaused]);

  const handleResetStage = useCallback(() => {
    setOverlayBanner(null);
    stageRef.current?.dispatch({ type: "RESET_STAGE" });
  }, []);

  const modeMeta = MODE_META[mode];

  return (
    <div
      className="flex min-h-dvh flex-col bg-canvas text-fg"
      style={{
        paddingTop: "env(safe-area-inset-top)",
        paddingRight: "env(safe-area-inset-right)",
        paddingLeft: "env(safe-area-inset-left)",
      }}
    >
      {/* ---------- Top HUD Bar (48px mobile / 64px desktop) ---------- */}
      <header className="sticky top-0 z-20 border-b border-line bg-surface">
        <div className="mx-auto flex h-12 max-w-[1920px] items-center justify-between gap-2 px-3 sm:px-4 lg:h-16 lg:px-6">
          {/* Wordmark + Mode Chip */}
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="font-display wordmark-shadow truncate text-display-1 tracking-wide text-gold uppercase lg:text-display-2">
              FOOTBALL KRILLION
            </span>
            <span
              className="notch-chip hidden border px-2 py-0.5 font-display text-display-1 uppercase sm:inline-flex"
              style={{
                color: modeMeta.accentVar,
                borderColor: modeMeta.accentVar,
                backgroundColor: tintedChipBackground(modeMeta.accentVar),
              }}
            >
              {modeMeta.chip}
            </span>
          </div>

          {/* Desktop Primary Navigation (lg+) */}
          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-1 lg:flex"
          >
            {NAV_TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  aria-current={isActive ? "page" : undefined}
                  className={`tactile-press inline-flex h-11 items-center gap-2 rounded-control border px-3.5 text-sm font-semibold ${
                    isActive
                      ? "border-gold bg-raised text-gold"
                      : "border-transparent text-fg-secondary hover:bg-overlay hover:text-fg"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Right HUD Controls: Krill Coins + Theme + Sound + Reduce Motion */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* Krill Coins Badge */}
            <div
              className="notch-chip hidden items-center gap-1.5 border border-line-strong bg-raised px-2.5 py-1 sm:inline-flex"
              title="Krill Coins (SYNTHETIC_FIXTURE balance)"
            >
              <KrillIcon className="h-4 w-4 shrink-0" />
              <span className="tabular font-display text-display-1 text-krill">
                300
              </span>
            </div>

            {/* Winter Krillion Theme Toggle */}
            <button
              type="button"
              onClick={handleToggleTheme}
              aria-pressed={theme === "christmas"}
              aria-label={`Winter Krillion theme: ${theme === "christmas" ? "On" : "Off"}`}
              title="Winter Krillion theme"
              className={`tactile-press inline-flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-control border px-2.5 text-xs font-semibold ${
                theme === "christmas"
                  ? "border-frost bg-raised text-frost"
                  : "border-line-strong bg-raised text-fg-secondary hover:text-fg"
              }`}
            >
              <Snowflake className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="hidden xl:inline">
                {theme === "christmas" ? "Winter" : "Night"}
              </span>
            </button>

            {/* Sound Toggle */}
            <button
              type="button"
              onClick={handleToggleSound}
              aria-pressed={!isMuted}
              aria-label={`Sound: ${isMuted ? "Muted" : "On"}`}
              title="Sound"
              className="tactile-press inline-flex h-11 min-w-11 items-center justify-center rounded-control border border-line-strong bg-raised px-2.5 text-fg-secondary hover:text-fg"
            >
              {isMuted ? (
                <VolumeX className="h-4 w-4 text-danger" aria-hidden="true" />
              ) : (
                <Volume2 className="h-4 w-4 text-emerald" aria-hidden="true" />
              )}
            </button>

            {/* Reduce Motion Toggle (System / On / Off) */}
            <button
              type="button"
              onClick={handleCycleMotion}
              aria-label={`Reduce motion: ${MOTION_LABELS[motionPref]}`}
              title={`Reduce motion: ${MOTION_LABELS[motionPref]}`}
              className={`tactile-press inline-flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-control border px-2.5 text-xs font-semibold ${
                effectiveReducedMotion
                  ? "border-gold bg-raised text-gold"
                  : "border-line-strong bg-raised text-fg-secondary hover:text-fg"
              }`}
            >
              <Wind className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="hidden md:inline">
                Motion: {MOTION_LABELS[motionPref]}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* ---------- Main Hybrid Shell: Stacked Mobile / Split Desktop (lg+) ---------- */}
      <main className="mx-auto grid w-full max-w-[1920px] flex-1 grid-cols-1 gap-4 px-0 pt-0 pb-24 md:max-w-[720px] md:px-6 md:pt-4 lg:max-w-[1920px] lg:grid-cols-[1fr_360px] lg:items-start lg:gap-6 lg:px-6 lg:py-6 xl:grid-cols-[1fr_420px]">
        {/* Hero Stadium Stage Column */}
        <section
          aria-label="64-bit pixel stadium stage"
          className="flex flex-col gap-2"
        >
          <PixelStadiumStage
            ref={stageRef}
            theme={theme}
            reducedMotion={effectiveReducedMotion}
            equippedSkinId={equippedSkin.id}
            equippedRig={equippedSkin.rig}
            skinDisplayName={equippedSkin.name}
            overlayBanner={overlayBanner}
            onStateChange={setStageState}
            onFitChange={setFitResult}
          />

          {/* Compact Stage Telemetry Strip */}
          <div className="mx-3 flex flex-wrap items-center justify-between gap-2 rounded-control border border-line bg-surface px-3 py-2 text-xs md:mx-0">
            <div className="flex flex-wrap items-center gap-2 font-medium text-fg-secondary">
              <span className="tabular font-semibold text-fg">
                {DEFAULT_STAGE_VIEWPORT_CONFIG.logicalWidth}×
                {DEFAULT_STAGE_VIEWPORT_CONFIG.logicalHeight}
              </span>
              <span className="text-line-strong">·</span>
              <span className="tabular text-gold">×{fitResult.scale}</span>
              <span className="text-line-strong">·</span>
              <span className="uppercase">
                {stageState.rendererBackend === "uninitialized"
                  ? "BOOT"
                  : stageState.rendererBackend}
              </span>
              <span className="text-line-strong">·</span>
              <span className="tabular text-emerald">
                {stageState.fps} FPS
              </span>
              <span className="hidden text-line-strong sm:inline">·</span>
              <span className="hidden text-fg-muted sm:inline">
                {theme === "christmas" ? "Winter Krillion" : "Matchday Night"}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleTogglePause}
                className="tactile-press inline-flex h-11 items-center gap-1.5 rounded-control border border-line-strong bg-raised px-3 text-xs font-semibold text-fg hover:bg-overlay"
              >
                {stageState.isPaused ? (
                  <>
                    <Play className="h-3.5 w-3.5 text-emerald" aria-hidden="true" />
                    <span>Resume</span>
                  </>
                ) : (
                  <>
                    <Pause className="h-3.5 w-3.5 text-gold" aria-hidden="true" />
                    <span>Pause</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleResetStage}
                aria-label="Reset stage"
                className="tactile-press inline-flex h-11 items-center gap-1.5 rounded-control border border-line-strong bg-raised px-3 text-xs font-semibold text-fg-secondary hover:bg-overlay hover:text-fg"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reset</span>
              </button>
            </div>
          </div>
        </section>

        {/* Right / Lower Control Panel (Cabinet Notch Card) */}
        <aside
          aria-label="Match and stage sandbox controls"
          className="px-3 md:px-0"
        >
          <div className="notch-panel border border-line bg-surface p-4">
            {activeTab !== "play" ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between border-b border-line pb-3">
                  <div>
                    <p className="font-display text-display-1 text-gold uppercase">
                      {NAV_TABS.find((t) => t.id === activeTab)?.label}
                    </p>
                    <p className="text-xs text-fg-secondary">
                      Scheduled for Phase 2–3 milestone
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab("play")}
                    className="btn btn-secondary h-11 text-xs"
                  >
                    <span className="btn-face px-3">Back to Play</span>
                  </button>
                </div>
                <p className="text-sm text-fg-secondary">
                  {activeTab === "locker_room" &&
                    "Locker Room (PB08) will host full 4-category skin filtering, 96×128 portraits, and live animation previews. Use the Play sandbox below to test all 4 starter modular rigs right now."}
                  {activeTab === "gacha" &&
                    "Gacha (PB08) will offer F2P All-Star Mix, Team Entity, Signature Crossover, and Christmas Limited banners using earned Krill Coins and Gacha Tickets with Epic 10-pull guarantee and 50-pull Legendary hard pity."}
                  {activeTab === "leaderboard" &&
                    "Leaderboard (PB12) will display Daily Challenge, Weekly Ranked (Monday 00:00 UTC reset), and Global Career rankings."}
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {/* 1. Mode Selector & Fair Ranked Integrity */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xs font-bold tracking-wider text-fg-secondary uppercase">
                      Game Mode
                    </h2>
                    <span className="text-xs text-fg-muted">
                      {modeMeta.title}
                    </span>
                  </div>

                  <div
                    role="radiogroup"
                    aria-label="Select game mode"
                    className="grid grid-cols-3 gap-2"
                  >
                    {GAME_MODES.map((m) => {
                      const meta = MODE_META[m];
                      const selected = mode === m;
                      return (
                        <button
                          key={m}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          onClick={() => setMode(m)}
                          className="tactile-press notch-chip flex h-11 items-center justify-center border font-display text-display-1 uppercase"
                          style={{
                            borderColor: selected
                              ? meta.accentVar
                              : "var(--fk-border-strong)",
                            color: selected
                              ? meta.accentVar
                              : "var(--fk-text-secondary)",
                            backgroundColor: selected
                              ? tintedChipBackground(meta.accentVar)
                              : "var(--fk-bg-raised)",
                          }}
                        >
                          {meta.chip}
                        </button>
                      );
                    })}
                  </div>

                  {/* Transparent Mode Integrity Banner */}
                  <div className="rounded-control border border-line bg-raised px-3 py-2 text-xs">
                    {mode === "ranked" && (
                      <p className="font-semibold text-tier-outside-box">
                        Cosmetic only · no bonus in Ranked
                      </p>
                    )}
                    {mode === "daily" && (
                      <p className="text-fg-secondary">
                        Fair 7-prompt global pack · 0 skin bonus · Resets 00:00
                        UTC
                      </p>
                    )}
                    {mode === "casual" && (
                      <div className="space-y-1">
                        <p className="font-semibold text-emerald">
                          Casual Skin Bonus Active (Base score + Skin bonus)
                        </p>
                        <ul className="space-y-0.5 text-fg-secondary">
                          {effectiveBonuses.map((bonus) => (
                            <li key={`${bonus.type}-${bonus.value}`}>
                              · {bonus.description}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                </div>

                {/* 2. Starter 4-Category Modular Rig Switcher */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xs font-bold tracking-wider text-fg-secondary uppercase">
                      Modular 64-Bit Striker Rig
                    </h2>
                    <span className="text-xs text-fg-muted">
                      SYNTHETIC_FIXTURE
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {SYNTHETIC_FIXTURE_SKINS.map((skin) => {
                      const rarity = SKIN_RARITY_TOKENS[skin.rarity];
                      const isEquipped = skin.id === equippedSkin.id;
                      const cleanName = skin.name.replace(
                        " (SYNTHETIC_FIXTURE)",
                        ""
                      );
                      return (
                        <button
                          key={skin.id}
                          type="button"
                          onClick={() => handleSelectSkin(skin)}
                          aria-pressed={isEquipped}
                          className={`tactile-press relative flex min-h-14 flex-col items-start justify-between rounded-control p-2 text-left ${
                            rarity.hasGradientFrame && isEquipped
                              ? "rarity-ur-frame p-[2px]"
                              : ""
                          }`}
                          style={
                            rarity.hasGradientFrame && isEquipped
                              ? undefined
                              : {
                                  borderWidth:
                                    rarity.frameTreatment === "solid-1"
                                      ? "1px"
                                      : "2px",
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
                            className={`flex w-full flex-col gap-1 rounded-[4px] ${
                              rarity.hasGradientFrame && isEquipped
                                ? "bg-raised p-1.5"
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
                            <span className="truncate text-sm font-semibold text-fg">
                              {cleanName}
                            </span>
                            <span className="text-xs text-fg-muted">
                              {CATEGORY_SHORT_LABELS[skin.category]}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 3. Goal & Miss Tier Banner Previewer */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xs font-bold tracking-wider text-fg-secondary uppercase">
                      Stage Goal &amp; Tier Preview
                    </h2>
                    <span className="text-xs text-fg-muted">
                      5 Tiers + Miss
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    {GOAL_TIERS.map((tier) => {
                      const token = GOAL_TIER_TOKENS[tier];
                      return (
                        <button
                          key={tier}
                          type="button"
                          onClick={() => handleTriggerPreview(tier)}
                          className="tactile-press notch-chip flex min-h-11 flex-col justify-between border px-2.5 py-1.5 text-left"
                          style={{
                            borderColor: token.colorVar,
                            backgroundColor: tintedChipBackground(
                              token.colorVar
                            ),
                          }}
                        >
                          <div className="flex w-full items-center justify-between gap-1">
                            <span
                              className="flex items-center gap-0.5"
                              aria-hidden="true"
                            >
                              {[1, 2, 3, 4, 5].map((pip) => (
                                <span
                                  key={pip}
                                  className="inline-block h-1.5 w-1.5"
                                  style={{
                                    backgroundColor:
                                      pip <= token.pips
                                        ? token.colorVar
                                        : "transparent",
                                    border:
                                      pip <= token.pips
                                        ? `1px solid ${token.colorVar}`
                                        : "1px solid var(--fk-border-strong)",
                                  }}
                                />
                              ))}
                            </span>
                            <span className="tabular text-xs font-bold text-fg">
                              {token.points} pts
                            </span>
                          </div>
                          <span
                            className="mt-1 font-display text-display-1 uppercase"
                            style={{ color: token.colorVar }}
                          >
                            {token.label}
                          </span>
                        </button>
                      );
                    })}

                    <button
                      type="button"
                      onClick={() => handleTriggerPreview("miss")}
                      className="tactile-press notch-chip flex min-h-11 flex-col justify-between border border-line-strong bg-raised px-2.5 py-1.5 text-left hover:bg-overlay"
                    >
                      <div className="flex w-full items-center justify-between gap-1">
                        <span
                          className="flex items-center gap-0.5"
                          aria-hidden="true"
                        >
                          {[1, 2, 3, 4, 5].map((pip) => (
                            <span
                              key={pip}
                              className="inline-block h-1.5 w-1.5 border border-line-strong"
                            />
                          ))}
                        </span>
                        <span className="tabular text-xs font-bold text-fg-muted">
                          0 pts
                        </span>
                      </div>
                      <span className="mt-1 font-display text-display-1 text-fg-muted uppercase">
                        SAVED!
                      </span>
                    </button>
                  </div>
                </div>

                {/* 4. PB02 Trivia Input Slot & Focus-Freeze Verification */}
                <div className="space-y-2 border-t border-line pt-3">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="pb01-sandbox-input"
                      className="text-xs font-bold tracking-wider text-fg-secondary uppercase"
                    >
                      Trivia Answer Slot (PB02)
                    </label>
                    <span className="text-xs text-fg-muted">
                      Focus freezes stage ×N
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      id="pb01-sandbox-input"
                      type="text"
                      value={sandboxInput}
                      onChange={(e) => setSandboxInput(e.target.value)}
                      placeholder="Type a name…"
                      aria-describedby="pb02-handoff-note"
                      className="h-12 min-w-0 flex-1 rounded-control border border-line-strong bg-raised px-3 text-base font-semibold text-fg placeholder:text-fg-muted focus-visible:outline-2 focus-visible:outline-focus"
                    />
                    <button
                      type="button"
                      onClick={() => handleTriggerPreview("screamer")}
                      className="btn btn-primary h-[52px] shrink-0 lg:h-12"
                    >
                      <span className="btn-face px-4 text-base">Lock in</span>
                    </button>
                  </div>

                  <p
                    id="pb02-handoff-note"
                    className="text-xs text-fg-muted"
                  >
                    PB02 will wire the full 7-prompt trivia loop (3s preview,
                    25s countdown bar, and fuzzy autocomplete) into this panel.
                  </p>
                </div>
              </div>
            )}
          </div>
        </aside>
      </main>

      {/* ---------- Mobile Bottom Tab Bar (64px + safe-area-inset-bottom) ---------- */}
      <nav
        aria-label="Mobile primary navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface lg:hidden"
        style={{
          paddingBottom: "env(safe-area-inset-bottom)",
        }}
      >
        <div className="grid h-16 grid-cols-4">
          {NAV_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                aria-current={isActive ? "page" : undefined}
                className={`tactile-press flex min-h-11 flex-col items-center justify-center gap-1 px-1 text-xs font-semibold ${
                  isActive ? "text-gold" : "text-fg-secondary"
                }`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
