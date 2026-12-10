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
  type ReactNode,
} from "react";
import {
  GOAL_ANIMATIONS,
  GOAL_OUTCOMES,
  getAnimationsForOutcome,
  type GameMode,
  type GoalAnimationId,
  type GoalOutcome,
  type ThemeId,
} from "@/contracts/game";
import { isSkinBonusActive, type SkinDefinition } from "@/contracts/skins";
import {
  DEFAULT_STAGE_VIEWPORT_CONFIG,
  INITIAL_STAGE_STATE,
  type StageCommand,
  type StageState,
} from "@/contracts/stage";
import {
  EquippedStrikerPlate,
  KickOffPlate,
  MatchHud,
  MatchMenuSheet,
  MatchScreen,
  StageBanner,
  useMatchFlow,
} from "@/components/match";
import {
  PixelStadiumStage,
  type PixelStadiumStageHandle,
} from "@/components/stage/PixelStadiumStage";
import { GachaPreview } from "@/components/tabs/GachaPreview";
import { LeaderboardPreview } from "@/components/tabs/LeaderboardPreview";
import { LockerRoomPreview } from "@/components/tabs/LockerRoomPreview";
import { Toast, type ToastMessage } from "@/components/ui/Toast";
import {
  SYNTHETIC_ENTITY_CATALOG,
  type AutocompleteEntity,
} from "@/engine/match";
import {
  computeStageFit,
  type StageFitResult,
} from "@/engine/stage/fitStage";
import type { StageAnimationEvent } from "@/engine/stage/stadiumStageController";
import {
  createApiRepositories,
  fetchEntityCatalog,
} from "@/repositories/api";
import {
  SYNTHETIC_FIXTURE_SKINS,
  createLocalUserPreferencesRepository,
} from "@/repositories/local";
import {
  resolveEffectiveReducedMotion,
  setClientMotionPreference,
  setClientTheme,
  type MotionPreference,
} from "@/ui/theme";
import { GOAL_OUTCOME_TOKENS, GOAL_TIER_TOKENS, tintedChipBackground } from "@/ui/tokens";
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

function computeNextUtcMidnightIso(): string {
  const now = new Date();
  const next = new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate() + 1,
      0,
      0,
      0,
      0
    )
  );
  return next.toISOString();
}

export function FootballKrillionShell({
  initialTheme,
  initialMotionPreference,
}: FootballKrillionShellProps) {
  const stageRef = useRef<PixelStadiumStageHandle | null>(null);
  const prefsRepo = useMemo(() => createLocalUserPreferencesRepository(), []);
  const { triviaRepo, matchRepo } = useMemo(() => createApiRepositories(), []);
  const [entityCatalog, setEntityCatalog] = useState<
    readonly AutocompleteEntity[]
  >(SYNTHETIC_ENTITY_CATALOG);
  const [isSyntheticCatalogFallback, setIsSyntheticCatalogFallback] =
    useState(false);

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
  const [krillCoins, setKrillCoins] = useState<number>(300);
  const [leaderboardRefreshKey, setLeaderboardRefreshKey] = useState(0);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastSeqRef = useRef(0);

  // Dev debug sandbox gated strictly behind ?debug=1
  const [debugEnabled, setDebugEnabled] = useState(false);
  const [debugBanner, setDebugBanner] = useState<{
    readonly outcome: GoalOutcome;
    readonly animationId: GoalAnimationId;
  } | null>(null);
  const pendingDebugAnimRef = useRef<{
    readonly outcome: GoalOutcome;
    readonly animationId: GoalAnimationId;
  } | null>(null);
  const debugBannerTimerRef = useRef<number | null>(null);

  const [stageState, setStageState] = useState<StageState>({
    ...INITIAL_STAGE_STATE,
    theme: initialTheme,
    equippedSkinId: SYNTHETIC_FIXTURE_SKINS[0]!.id,
  });
  const [fitResult, setFitResult] = useState<StageFitResult>(() =>
    computeStageFit(
      DEFAULT_STAGE_VIEWPORT_CONFIG.logicalWidth,
      DEFAULT_STAGE_VIEWPORT_CONFIG.logicalHeight,
      1
    )
  );

  const [dailyResetAtIso] = useState<string>(() => computeNextUtcMidnightIso());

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

  const showToast = useCallback((text: string) => {
    toastSeqRef.current += 1;
    setToast({ id: toastSeqRef.current, text });
  }, []);

  const dismissToast = useCallback(() => {
    setToast(null);
  }, []);

  const stageDispatch = useCallback((command: StageCommand) => {
    stageRef.current?.dispatch(command);
  }, []);

  const handleSelectMode = useCallback(
    (nextMode: GameMode) => {
      setMode(nextMode);
      void prefsRepo.savePreferences({ lastMode: nextMode });
    },
    [prefsRepo]
  );

  const flow = useMatchFlow({
    mode,
    theme,
    equippedSkin,
    stageDispatch,
    onSelectMode: handleSelectMode,
    onToast: showToast,
    onMatchCompleted: (summary) => {
      setKrillCoins((prev) => prev + summary.krillCoinsEarned);
      setLeaderboardRefreshKey((k) => k + 1);
    },
    triviaRepo,
    matchRepo,
    entityCatalog,
  });

  // Load client-safe curated autocomplete entity catalog from GET /api/entities
  useEffect(() => {
    let cancelled = false;
    void fetchEntityCatalog()
      .then((res) => {
        if (cancelled) {
          return;
        }
        if (res.entities.length > 0) {
          setEntityCatalog(res.entities);
        }
        setIsSyntheticCatalogFallback(res.isSyntheticFallback);
      })
      .catch(() => {
        if (!cancelled) {
          setIsSyntheticCatalogFallback(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Read ?debug=1 client-side without affecting SSR static generation
  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }
    const params = new URLSearchParams(window.location.search);
    if (params.get("debug") === "1") {
      const enable = window.setTimeout(() => setDebugEnabled(true), 0);
      return () => window.clearTimeout(enable);
    }
  }, []);

  // Hydrate persisted sound/skin/mode preferences from local repository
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
      if (prefs.lastMode) {
        setMode(prefs.lastMode);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [prefsRepo]);

  useEffect(() => {
    return () => {
      if (debugBannerTimerRef.current !== null) {
        window.clearTimeout(debugBannerTimerRef.current);
      }
    };
  }, []);

  const handleToggleTheme = useCallback(() => {
    const next: ThemeId = theme === "christmas" ? "matchday" : "christmas";
    setTheme(next);
    void setClientTheme(next, prefsRepo);
  }, [theme, prefsRepo]);

  const handleSelectMotion = useCallback(
    (next: MotionPreference) => {
      setMotionPref(next);
      void setClientMotionPreference(next, systemPrefersReduced, prefsRepo);
    },
    [systemPrefersReduced, prefsRepo]
  );

  const handleCycleMotion = useCallback(() => {
    const idx = MOTION_CYCLE.indexOf(motionPref);
    const next = MOTION_CYCLE[(idx + 1) % MOTION_CYCLE.length]!;
    handleSelectMotion(next);
  }, [motionPref, handleSelectMotion]);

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

  const handleStageStateChange = useCallback(
    (next: StageState) => {
      setStageState(next);
      flow.handleStageStateChange(next);
    },
    [flow]
  );

  const handleDebugPreviewAnimation = useCallback(
    (animationId: GoalAnimationId) => {
      const meta = GOAL_ANIMATIONS[animationId];
      const outcome = meta.outcome;
      const basePoints = GOAL_OUTCOME_TOKENS[outcome].points;
      const bonusPct =
        equippedSkin.casualBonuses.find((b) => b.type === "score_percent")
          ?.value ?? 0;
      const skinBonusPoints =
        outcome !== "miss" && isSkinBonusActive(mode)
          ? Math.round((basePoints * bonusPct) / 100)
          : 0;

      pendingDebugAnimRef.current = { outcome, animationId };
      setDebugBanner(null);
      if (debugBannerTimerRef.current !== null) {
        window.clearTimeout(debugBannerTimerRef.current);
        debugBannerTimerRef.current = null;
      }

      stageDispatch({
        type: "PLAY_ANIMATION",
        animationId,
        outcome,
        pointsAwarded: basePoints,
        skinBonusPoints,
      });
    },
    [equippedSkin, mode, stageDispatch]
  );

  const handleStageAnimationEvent = useCallback(
    (event: StageAnimationEvent) => {
      flow.handleStageAnimationEvent(event);
      const pending = pendingDebugAnimRef.current;
      if (!pending || pending.animationId !== event.animationId) {
        return;
      }
      if (event.type === "impact") {
        setDebugBanner(pending);
        if (debugBannerTimerRef.current !== null) {
          window.clearTimeout(debugBannerTimerRef.current);
        }
        debugBannerTimerRef.current = window.setTimeout(() => {
          setDebugBanner(null);
        }, 2400);
      } else if (event.type === "complete") {
        pendingDebugAnimRef.current = null;
        if (debugBannerTimerRef.current !== null) {
          window.clearTimeout(debugBannerTimerRef.current);
          debugBannerTimerRef.current = null;
        }
        setDebugBanner(null);
      }
    },
    [flow]
  );

  // Compose stage DOM overlay cleanly for current beat
  const showMatchBanner =
    (flow.ui.beat === "reveal_playing" || flow.ui.beat === "reveal_holding") &&
    flow.engine.lastResult !== null;

  let stageOverlay: ReactNode = null;
  if (flow.isInMatch) {
    if (showMatchBanner && flow.engine.lastResult) {
      stageOverlay = (
        <StageBanner
          outcome={flow.engine.lastResult.outcome}
          animationId={flow.engine.lastResult.animationId}
          stageCssWidth={fitResult.cssWidth}
          visible
        />
      );
    } else if (flow.ui.kickoffPlateVisible) {
      stageOverlay = (
        <KickOffPlate visible stageCssWidth={fitResult.cssWidth} />
      );
    }
  } else if (debugBanner) {
    stageOverlay = (
      <StageBanner
        outcome={debugBanner.outcome}
        animationId={debugBanner.animationId}
        stageCssWidth={fitResult.cssWidth}
        visible
      />
    );
  } else if (activeTab === "play" && flow.ui.beat === "lobby") {
    stageOverlay = (
      <EquippedStrikerPlate
        skin={equippedSkin}
        mode={mode}
        onPress={() => setActiveTab("locker_room")}
      />
    );
  }

  const clockRunning =
    flow.ui.beat === "preview" ||
    flow.ui.beat === "answering_typing" ||
    flow.ui.beat === "answering_submitting";

  return (
    <div
      className="flex min-h-dvh flex-col bg-canvas text-fg"
      style={{
        paddingTop: "env(safe-area-inset-top)",
        paddingRight: "env(safe-area-inset-right)",
        paddingLeft: "env(safe-area-inset-left)",
      }}
    >
      {/* ---------- Top Header / Match HUD ---------- */}
      <header className="sticky top-0 z-20 border-b border-line bg-surface">
        {flow.isInMatch ? (
          <MatchHud
            mode={flow.engine.mode}
            promptIndex={flow.engine.currentPromptIndex}
            totalPrompts={flow.engine.totalPrompts}
            shots={flow.shots}
            baseScore={flow.engine.baseScore}
            skinBonusScore={flow.engine.skinBonusScore}
            skinBonusActive={flow.engine.skinBonusActive}
            compact={false}
            onOpenMenu={flow.openMenu}
            theme={theme}
            isMuted={isMuted}
            motionPref={motionPref}
            effectiveReducedMotion={effectiveReducedMotion}
            onToggleTheme={handleToggleTheme}
            onToggleSound={handleToggleSound}
            onCycleMotion={handleCycleMotion}
          />
        ) : (
          <div className="mx-auto flex h-12 max-w-[1920px] items-center justify-between gap-2 px-3 sm:px-4 lg:h-16 lg:px-6">
            {/* Wordmark (letter-spacing: 0 — never tracking-wide on Jersey 10) */}
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="font-display wordmark-shadow truncate text-display-1 text-gold uppercase lg:text-display-2">
                FOOTBALL KRILLION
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
              <div
                className="notch-chip hidden items-center gap-1.5 border border-line-strong bg-raised px-2.5 py-1 sm:inline-flex"
                title="Krill Coins"
              >
                <KrillIcon className="h-4 w-4 shrink-0" />
                <span className="tabular font-display text-display-1 text-krill">
                  {krillCoins}
                </span>
              </div>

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

              <button
                type="button"
                onClick={handleCycleMotion}
                aria-label={`Reduce motion: ${MOTION_LABELS[motionPref]}`}
                title={`Reduce motion: ${MOTION_LABELS[motionPref]}`}
                className={`tactile-press hidden h-11 min-w-11 items-center justify-center gap-1.5 rounded-control border px-2.5 text-xs font-semibold lg:inline-flex ${
                  effectiveReducedMotion
                    ? "border-gold bg-raised text-gold"
                    : "border-line-strong bg-raised text-fg-secondary hover:text-fg"
                }`}
              >
                <Wind className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="hidden xl:inline">
                  Motion: {MOTION_LABELS[motionPref]}
                </span>
              </button>
            </div>
          </div>
        )}
      </header>

      {/* ---------- Main Hybrid Shell: Stacked Mobile / Split Desktop (lg+) ---------- */}
      <main
        className={`mx-auto grid w-full max-w-[1920px] flex-1 grid-cols-1 gap-3 px-0 pt-0 md:max-w-[720px] md:px-6 md:pt-4 lg:max-w-[1920px] lg:grid-cols-[1fr_360px] lg:items-start lg:gap-6 lg:px-6 lg:py-6 xl:grid-cols-[1fr_420px] ${
          flow.isInMatch ? "pb-6" : "pb-24 lg:pb-6"
        }`}
      >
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
            overlay={stageOverlay}
            onStateChange={handleStageStateChange}
            onFitChange={setFitResult}
            onAnimationEvent={handleStageAnimationEvent}
          />

          {/* Dev-Only Stage Telemetry & 18-Animation Inspector Sandbox (?debug=1) */}
          {debugEnabled ? (
            <div
              data-testid="debug-sandbox"
              className="mx-3 space-y-2.5 rounded-control border border-line bg-surface p-3 text-xs md:mx-0"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 font-medium text-fg-secondary">
                  <span className="notch-chip border border-gold bg-raised px-1.5 py-0.5 text-[10px] font-bold text-gold uppercase">
                    Debug · 18 Anims
                  </span>
                  <span className="tabular font-semibold text-fg">
                    {DEFAULT_STAGE_VIEWPORT_CONFIG.logicalWidth}×
                    {DEFAULT_STAGE_VIEWPORT_CONFIG.logicalHeight}
                  </span>
                  <span>·</span>
                  <span className="tabular text-gold">
                    {fitResult.mode} ×{fitResult.scaleFactor}
                  </span>
                  <span>·</span>
                  <span className="uppercase">{stageState.rendererBackend}</span>
                  <span>·</span>
                  <span className="tabular text-emerald">
                    {stageState.fps} FPS
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleToggleTheme}
                    className={`tactile-press inline-flex h-8 items-center gap-1 rounded-control border px-2 text-xs font-semibold ${
                      theme === "christmas"
                        ? "border-frost bg-raised text-frost"
                        : "border-line-strong bg-raised text-fg-secondary"
                    }`}
                  >
                    <Snowflake className="h-3.5 w-3.5" />
                    <span>{theme === "christmas" ? "Christmas" : "Matchday"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleSelectMotion(effectiveReducedMotion ? "full" : "reduce")
                    }
                    className={`tactile-press inline-flex h-8 items-center gap-1 rounded-control border px-2 text-xs font-semibold ${
                      effectiveReducedMotion
                        ? "border-gold bg-raised text-gold"
                        : "border-line-strong bg-raised text-fg-secondary"
                    }`}
                  >
                    <Wind className="h-3.5 w-3.5" />
                    <span>
                      {effectiveReducedMotion ? "Reduced: On" : "Reduced: Off"}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      stageDispatch({
                        type: "SET_PAUSED",
                        paused: !stageState.isPaused,
                      })
                    }
                    className="tactile-press inline-flex h-8 items-center gap-1 rounded-control border border-line-strong bg-raised px-2 text-xs font-semibold text-fg"
                  >
                    {stageState.isPaused ? (
                      <>
                        <Play className="h-3.5 w-3.5 text-emerald" />
                        <span>Resume</span>
                      </>
                    ) : (
                      <>
                        <Pause className="h-3.5 w-3.5 text-gold" />
                        <span>Pause</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      pendingDebugAnimRef.current = null;
                      setDebugBanner(null);
                      stageDispatch({ type: "RESET_STAGE" });
                    }}
                    className="tactile-press inline-flex h-8 items-center gap-1 rounded-control border border-line-strong bg-raised px-2 text-xs font-semibold text-fg-secondary"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Reset</span>
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                {GOAL_OUTCOMES.map((outcome) => {
                  const variants = getAnimationsForOutcome(outcome);
                  const isMiss = outcome === "miss";
                  const tok = isMiss ? null : GOAL_TIER_TOKENS[outcome];
                  return (
                    <div
                      key={outcome}
                      className="grid grid-cols-1 gap-1 sm:grid-cols-[88px_1fr] sm:items-center"
                    >
                      <span
                        className="font-display text-[11px] font-semibold tracking-normal uppercase"
                        style={{ color: tok ? tok.colorVar : "var(--fk-text-muted)" }}
                      >
                        {tok ? tok.shortLabel : "Miss"}
                      </span>
                      <div className="grid grid-cols-3 gap-1">
                        {variants.map((anim) => {
                          const isActive =
                            stageState.activeAnimationId === anim.id;
                          return (
                            <button
                              key={anim.id}
                              type="button"
                              onClick={() =>
                                handleDebugPreviewAnimation(anim.id)
                              }
                              title={`${anim.label} (${anim.durationMs}ms, impact @${anim.impactAtMs}ms)`}
                              className="tactile-press truncate rounded-control border px-2 py-1 text-left text-[11px] font-semibold transition-colors"
                              style={
                                tok
                                  ? {
                                      color: isActive ? "#070B14" : tok.colorVar,
                                      borderColor: tok.colorVar,
                                      backgroundColor: isActive
                                        ? tok.colorVar
                                        : tintedChipBackground(tok.colorVar),
                                    }
                                  : {
                                      color: isActive
                                        ? "#070B14"
                                        : "var(--fk-text-secondary)",
                                      borderColor: isActive
                                        ? "var(--fk-text-primary)"
                                        : "var(--fk-border-strong)",
                                      backgroundColor: isActive
                                        ? "var(--fk-text-primary)"
                                        : "var(--fk-bg-raised)",
                                    }
                              }
                            >
                              {anim.variant}. {anim.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}
        </section>

        {/* Right / Lower Trivia & Tab Panel */}
        <aside aria-label="Match and game controls" className="px-3 md:px-0">
          <div className="notch-panel-frame border border-transparent p-3 lg:p-4">
            {activeTab === "play" || flow.isInMatch ? (
              <MatchScreen
                flow={flow}
                selectedMode={mode}
                onSelectMode={handleSelectMode}
                equippedSkin={equippedSkin}
                dailyResetAtIso={dailyResetAtIso}
                reducedMotion={effectiveReducedMotion}
                hudHeightPx={48}
                isPracticeBuild={
                  isSyntheticCatalogFallback ||
                  flow.engine.prompts.some((p) => Boolean(p.isSyntheticFixture))
                }
                onToast={showToast}
              />
            ) : activeTab === "locker_room" ? (
              <LockerRoomPreview
                skins={SYNTHETIC_FIXTURE_SKINS}
                equippedSkin={equippedSkin}
                onSelectSkin={handleSelectSkin}
              />
            ) : activeTab === "gacha" ? (
              <GachaPreview />
            ) : (
              <LeaderboardPreview
                matchRepo={matchRepo}
                refreshKey={leaderboardRefreshKey}
              />
            )}
          </div>
        </aside>
      </main>

      {/* ---------- Match Menu Sheet ---------- */}
      <MatchMenuSheet
        open={flow.ui.menuOpen}
        clockRunning={clockRunning}
        theme={theme}
        isMuted={isMuted}
        motionPref={motionPref}
        onToggleTheme={handleToggleTheme}
        onToggleSound={handleToggleSound}
        onSelectMotion={handleSelectMotion}
        onClose={flow.closeMenu}
        onQuitConfirmed={flow.quitToLobby}
      />

      {/* ---------- Mobile Bottom Tab Bar (hidden during active match) ---------- */}
      {!flow.isInMatch ? (
        <nav
          aria-label="Mobile primary navigation"
          data-testid="mobile-bottom-nav"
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
      ) : null}

      {/* ---------- Global Single Toaster ---------- */}
      <Toast
        toast={toast}
        isInMatch={flow.isInMatch}
        onDismiss={dismissToast}
      />
    </div>
  );
}
