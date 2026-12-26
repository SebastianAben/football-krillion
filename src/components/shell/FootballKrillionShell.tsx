"use client";

import {
  Gamepad2,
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
  GOAL_ANIMATIONS,
  type GameMode,
  type GoalAnimationId,
  type GoalOutcome,
  type ThemeId,
} from "@/contracts/game";
import type {
  DailyProgress,
  DailyProgressRepository,
  MatchRepository,
  TriviaRepository,
  UserPreferencesRepository,
} from "@/contracts/repositories";
import {
  GACHA_ECONOMY,
  type WalletDevAction,
  type WalletRepository,
  type WalletView,
} from "@/contracts/gacha";
import type { SkinDefinition } from "@/contracts/skins";
import {
  INITIAL_STAGE_STATE,
  type StageCommand,
  type StageState,
} from "@/contracts/stage";
import type { MatchSummary } from "@/contracts/trivia";
import {
  EquippedStrikerPlate,
  KickOffPlate,
  MATCH_UI_TIMING,
  MatchHud,
  MatchMenuSheet,
  MatchScreen,
  StageBanner,
  TopBar,
  useKeyboardSafeLayout,
  formatDailyEntryShareText,
  summaryToDailyEntry,
  useMatchFlow,
  type MatchSoundEvent,
} from "@/components/match";
import {
  getUtcDayClockReference,
  useUtcDayClock,
  type UtcDayClockReference,
} from "@/components/match/useUtcDayClock";
import {
  PixelStadiumStage,
  type PixelStadiumStageHandle,
} from "@/components/stage/PixelStadiumStage";
import { GachaPage } from "@/components/tabs/GachaPage";
import { celebrationName } from "@/components/tabs/gachaText";
import { LeaderboardPreview } from "@/components/tabs/LeaderboardPreview";
import { LockerRoomPreview, type LockerFilter } from "@/components/tabs/LockerRoomPreview";
import { Toast, type ToastMessage } from "@/components/ui/Toast";
import {
  attachUiTapListener,
  getGameSoundEngine,
  playMatchSoundEvent,
  playTunnelCue,
  type SoundEngine,
} from "@/engine/audio";
import {
  calculateScoreBreakdown,
  SYNTHETIC_ENTITY_CATALOG,
  type AutocompleteEntity,
} from "@/engine/match";
import {
  STAGE_ANSWERING_RECT,
  type StageCoverFitResult,
} from "@/engine/stage/fitStage";
import { useExitPresence } from "@/components/match/FloatingPanel";
import type { StageAnimationEvent } from "@/engine/stage/stadiumStageController";
import {
  createApiRepositories,
  fetchEntityCatalog,
  WALLET_CACHE_STORAGE_KEY,
  createApiWalletRepository,
  type ApiDailyStatus,
} from "@/repositories/api";
import {
  LOCAL_DAILY_PROGRESS_STORAGE_KEY,
  LOCAL_PREFERENCES_STORAGE_KEY,
  ALL_STAR_MIX,
  SKIN_ROSTER,
  createLocalDailyProgressRepository,
  createLocalUserPreferencesRepository,
  resolveStreakForDisplay,
} from "@/repositories/local";
import {
  resolveEffectiveReducedMotion,
  setClientMotionPreference,
  setClientTheme,
  type MotionPreference,
} from "@/ui/theme";
import { GOAL_OUTCOME_TOKENS, readStageLayoutInsets } from "@/ui/tokens";
import type { TunnelCue } from "@/engine/tunnel/player";
import { StageDebugDrawer } from "./StageDebugDrawer";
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
  readonly initialUtcNowMs?: number;
  readonly soundEngine?: SoundEngine;
  readonly prefsRepo?: UserPreferencesRepository;
  readonly dailyProgressRepo?: DailyProgressRepository;
  readonly walletRepo?: WalletRepository;
  readonly triviaRepo?: TriviaRepository & {
    readonly getDailyStatus?: (clientId?: string) => Promise<ApiDailyStatus>;
  };
  readonly matchRepo?: MatchRepository;
  readonly nowFn?: () => number;
}

/** The goal before a celebration that was asked for in the Locker Room. */
const CELEBRATION_CLIP: GoalAnimationId = "screamer_banana_trivela_rocket";
/** The last part of a celebration may run this long after the clip reports its end. */
const CELEBRATION_TAIL_MS = 1100;

const EMPTY_DAILY_PROGRESS: DailyProgress = {
  version: 1,
  currentStreak: 0,
  bestStreak: 0,
  lastCompletedDateUtc: null,
  recentCasualPromptIds: [],
  completedByDateUtc: {},
};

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

export function FootballKrillionShell({
  initialTheme,
  initialMotionPreference,
  initialUtcNowMs,
  soundEngine: providedSoundEngine,
  prefsRepo: providedPrefsRepo,
  dailyProgressRepo: providedDailyProgressRepo,
  walletRepo: providedWalletRepo,
  triviaRepo: providedTriviaRepo,
  matchRepo: providedMatchRepo,
  nowFn = Date.now,
}: FootballKrillionShellProps) {
  const shellRootRef = useRef<HTMLDivElement | null>(null);
  const dockRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<PixelStadiumStageHandle | null>(null);
  const defaultPrefsRepo = useMemo(
    () => createLocalUserPreferencesRepository(),
    []
  );
  const prefsRepo = providedPrefsRepo ?? defaultPrefsRepo;
  const defaultDailyProgressRepo = useMemo(
    () => createLocalDailyProgressRepository(),
    []
  );
  const dailyProgressRepo =
    providedDailyProgressRepo ?? defaultDailyProgressRepo;
  const defaultWalletRepo = useMemo(() => createApiWalletRepository(), []);
  const walletRepo = providedWalletRepo ?? defaultWalletRepo;
  const defaultApiRepos = useMemo(() => createApiRepositories(), []);
  const triviaRepo = providedTriviaRepo ?? defaultApiRepos.triviaRepo;
  const matchRepo = providedMatchRepo ?? defaultApiRepos.matchRepo;
  const soundEngine = useMemo(
    () => providedSoundEngine ?? getGameSoundEngine(),
    [providedSoundEngine]
  );

  const [dailyClockReference, setDailyClockReference] =
    useState<UtcDayClockReference | null>(null);
  const utcClock = useUtcDayClock(nowFn, dailyClockReference, initialUtcNowMs);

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
  const [prefsHydrated, setPrefsHydrated] = useState(false);
  const soundPreferenceChangedRef = useRef(false);

  const [activeTab, setActiveTab] = useState<NavTabId>("play");
  const [mode, setMode] = useState<GameMode>("casual");
  const [selectedSkinId, setSelectedSkinId] = useState<string>(
    GACHA_ECONOMY.starterSkinId
  );
  /** The server's wallet, or the last copy of it. Null for a first visit without a connection. */
  const [wallet, setWallet] = useState<WalletView | null>(null);
  const krillCoins = wallet?.krillCoins ?? 0;
  const equipRequestRef = useRef(0);
  const equipsInFlightRef = useRef(0);
  const [goalSkinId, setGoalSkinId] = useState<string | null>(null);
  const [quickReveal, setQuickReveal] = useState(false);
  /** A skin's own celebration on the pitch, asked for in the Locker Room. */
  const [celebrating, setCelebrating] = useState<SkinDefinition | null>(null);
  const [trySkinId, setTrySkinId] = useState<string | null>(null);
  const [lockerFilter, setLockerFilter] = useState<LockerFilter>("all");
  const [displayedKrillCoins, setDisplayedKrillCoins] = useState<number>(0);
  const walletHydratedRef = useRef(false);
  const displayedKrillCoinsRef = useRef(0);

  const [dailyProgress, setDailyProgress] =
    useState<DailyProgress>(EMPTY_DAILY_PROGRESS);
  const [serverDailyStatus, setServerDailyStatus] =
    useState<ApiDailyStatus | null>(null);
  const dailyStatusRequestRef = useRef(0);
  const lastDailyStatusDateRef = useRef<string | null>(null);
  const [dailyNotice, setDailyNotice] = useState<string | null>(null);
  const [lastDailyNewBest, setLastDailyNewBest] = useState(false);

  const [leaderboardRefreshKey, setLeaderboardRefreshKey] = useState(0);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastSeqRef = useRef(0);

  // Dev debug sandbox gated strictly behind ?debug=1
  const [debugEnabled, setDebugEnabled] = useState(false);
  const [safeZones, setSafeZones] = useState(false);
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
    equippedSkinId: GACHA_ECONOMY.starterSkinId,
  });
  const [fitResult, setFitResult] = useState<StageCoverFitResult | null>(null);
  const handleFitChange = useCallback((fit: StageCoverFitResult) => {
    const root = shellRootRef.current;
    if (root) {
      const { parLeftX, parRightX, ...verticalAnchors } = fit.anchors;
      for (const [row, value] of Object.entries(verticalAnchors)) {
        root.style.setProperty(`--fk-stage-${row}`, `${value}px`);
      }
      root.style.setProperty("--fk-stage-par-left", `${parLeftX}px`);
      root.style.setProperty("--fk-stage-par-right", `${parRightX}px`);
    }
    setFitResult(fit);
  }, []);

  const effectiveReducedMotion = resolveEffectiveReducedMotion(
    motionPref,
    systemPrefersReduced
  );

  const equippedSkin = useMemo(
    () =>
      SKIN_ROSTER.find((skin) => skin.id === selectedSkinId) ??
      SKIN_ROSTER[0]!,
    [selectedSkinId]
  );

  const activeDailyDateUtc = utcClock.todayKey;

  const todayDailyEntry = useMemo(() => {
    const localEntry = dailyProgress.completedByDateUtc[activeDailyDateUtc];
    if (localEntry && !localEntry.provisional) {
      return localEntry;
    }
    if (
      serverDailyStatus?.serverDailyDateUtc === activeDailyDateUtc &&
      serverDailyStatus.attempt?.summary
    ) {
      return summaryToDailyEntry(
        serverDailyStatus.attempt.summary,
        activeDailyDateUtc
      );
    }
    return localEntry ?? null;
  }, [dailyProgress.completedByDateUtc, activeDailyDateUtc, serverDailyStatus]);

  const dailyInProgress =
    todayDailyEntry === null &&
    serverDailyStatus?.serverDailyDateUtc === activeDailyDateUtc &&
    serverDailyStatus.attempt?.summary === null;

  const dailyStreak = useMemo(
    () => resolveStreakForDisplay(dailyProgress, activeDailyDateUtc),
    [dailyProgress, activeDailyDateUtc]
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

  const getStagePlayback = useCallback(() => stageRef.current?.getPlayback(), []);

  const walletChangesRef = useRef(0);
  const applyWallet = useCallback((next: WalletView) => {
    walletChangesRef.current += 1;
    if (!walletHydratedRef.current) {
      // The first balance appears at once; only later changes count up.
      walletHydratedRef.current = true;
      displayedKrillCoinsRef.current = next.krillCoins;
      setDisplayedKrillCoins(next.krillCoins);
    }
    setWallet(next);
    // A tap that the server has not answered yet is newer than this wallet.
    if (equipsInFlightRef.current > 0) return;
    setSelectedSkinId(next.equippedSkinId);
    void prefsRepo.savePreferences({ equippedSkinId: next.equippedSkinId });
  }, [prefsRepo]);

  const refreshWallet = useCallback(async () => {
    let next: WalletView;
    let changes: number;
    // An answer from before a pull or an equip would undo it on the screen.
    do {
      changes = walletChangesRef.current;
      next = await walletRepo.getWallet();
    } while (changes !== walletChangesRef.current);
    applyWallet(next);
  }, [walletRepo, applyWallet]);

  const refreshDailyStatus = useCallback(async (requestedDate?: string) => {
    if (typeof triviaRepo.getDailyStatus !== "function") {
      return;
    }
    const request = ++dailyStatusRequestRef.current;
    if (requestedDate) {
      lastDailyStatusDateRef.current = requestedDate;
    }
    try {
      const status = await triviaRepo.getDailyStatus();
      if (dailyStatusRequestRef.current !== request) {
        return;
      }
      lastDailyStatusDateRef.current = status.serverDailyDateUtc;
      setServerDailyStatus(status);
      setDailyClockReference(getUtcDayClockReference(
        nowFn(),
        status.serverDailyDateUtc,
        status.serverNowMs
      ));
      const attempt = status.attempt;
      if (!attempt) {
        return;
      }
      const progress = await dailyProgressRepo.getProgress();
      if (dailyStatusRequestRef.current !== request) {
        return;
      }
      const localEntry = progress.completedByDateUtc[
        attempt.summary?.dailyDateUtc ?? status.serverDailyDateUtc
      ];
      const playedLocally = localEntry?.provisional && localEntry.matchId === attempt.matchId;
      let finishedNow = false;
      let summary = attempt.summary;
      if (!summary && playedLocally) {
        summary = await matchRepo.completeMatch(attempt.matchId, { forfeit: true });
        finishedNow = true;
      }
      if (!summary) {
        return;
      }
      // The server paid the match while finishing it.
      if (finishedNow) void refreshWallet().catch(() => {});
      const entry = summaryToDailyEntry(summary, status.serverDailyDateUtc);
      const updated = await dailyProgressRepo.recordCompletion(entry);
      if (dailyStatusRequestRef.current === request) {
        setDailyProgress(updated);
      }
    } catch {
      // Keep using the last clock reference and local progress while offline.
    }
  }, [triviaRepo, matchRepo, dailyProgressRepo, nowFn, refreshWallet]);

  const handleSelectMode = useCallback(
    (nextMode: GameMode) => {
      setMode(nextMode);
      setDailyNotice(null);
      void prefsRepo.savePreferences({ lastMode: nextMode });
    },
    [prefsRepo]
  );

  const handleSoundEvent = useCallback(
    (event: MatchSoundEvent) => {
      if (prefsHydrated && !isMuted) {
        playMatchSoundEvent(event, { engine: soundEngine, theme });
      }
    },
    [soundEngine, theme, prefsHydrated, isMuted]
  );

  const recordDailySummary = useCallback(
    async (summary: MatchSummary, fallbackDateUtc: string) => {
      const prevProgress = await dailyProgressRepo.getProgress();
      const entry = summaryToDailyEntry(summary, fallbackDateUtc);
      const nextProgress = await dailyProgressRepo.recordCompletion(entry);
      setDailyProgress(nextProgress);
      setLastDailyNewBest(
        nextProgress.bestStreak > prevProgress.bestStreak &&
          nextProgress.currentStreak === nextProgress.bestStreak
      );
    },
    [dailyProgressRepo]
  );

  const handleMatchCompleted = useCallback(
    (summary: MatchSummary, promptIds: readonly string[]) => {
      setLeaderboardRefreshKey((k) => k + 1);

      // The server pays a match when it completes it; the browser only asks for the new balance.
      if (!summary.provisional) void refreshWallet().catch(() => {});

      if (summary.mode === "daily") {
        void recordDailySummary(summary, activeDailyDateUtc).then(() =>
          refreshDailyStatus()
        );
      } else if (summary.mode === "casual" && promptIds.length > 0) {
        void dailyProgressRepo
          .recordCasualMatch(promptIds)
          .then((updated) => {
            setDailyProgress(updated);
          })
          .catch(() => {});
      }
    },
    [
      refreshWallet,
      recordDailySummary,
      activeDailyDateUtc,
      refreshDailyStatus,
      dailyProgressRepo,
    ]
  );

  const handleDailyAlreadyPlayed = useCallback(
    (details: {
      readonly existingMatchId: string;
      readonly summary?: MatchSummary;
      readonly completedHere: boolean;
    }) => {
      const { summary, completedHere } = details;
      if (summary && completedHere) {
        handleMatchCompleted(summary, []);
        return;
      }
      if (summary) {
        void dailyProgressRepo.getProgress().then((progress) => {
          const entry = progress.completedByDateUtc[summary.dailyDateUtc ?? activeDailyDateUtc];
          // Leave this device's pending reward eligible for reconciliation through Daily status.
          if (entry?.provisional && entry.matchId === summary.matchId) {
            return;
          }
          return recordDailySummary(summary, activeDailyDateUtc);
        }).catch(() => {});
      }
      void refreshDailyStatus();
    },
    [handleMatchCompleted, dailyProgressRepo, recordDailySummary, activeDailyDateUtc, refreshDailyStatus]
  );

  const handleDailyDateRolled = useCallback(
    (serverDailyDateUtc: string) => {
      setDailyClockReference(getUtcDayClockReference(nowFn(), serverDailyDateUtc));
      setServerDailyStatus(null);
      setDailyNotice(
        `Today's Daily just rolled over to ${serverDailyDateUtc}`
      );
      void refreshDailyStatus(serverDailyDateUtc);
    },
    [nowFn, refreshDailyStatus]
  );

  const flow = useMatchFlow({
    mode,
    theme,
    equippedSkin,
    stageDispatch,
    getStagePlayback,
    onSelectMode: handleSelectMode,
    onToast: showToast,
    onSoundEvent: handleSoundEvent,
    onMatchCompleted: handleMatchCompleted,
    onCoinsPaid: () => void refreshWallet().catch(() => {}),
    dailyDateUtc: activeDailyDateUtc,
    recentCasualPromptIds: dailyProgress.recentCasualPromptIds,
    onDailyAlreadyPlayed: handleDailyAlreadyPlayed,
    onDailyDateRolled: handleDailyDateRolled,
    triviaRepo,
    matchRepo,
    entityCatalog,
  });

  const shellMode = flow.isInMatch ? "match"
    : celebrating ? "celebration"
    : activeTab !== "play" ? "page"
    : flow.ui.beat === "summary" || flow.ui.restarting ? "summary"
    : "lobby";
  const isInMatch = shellMode === "match";
  // A tab opened while the match was still loading would hide Full Time.
  if (isInMatch && activeTab !== "play") setActiveTab("play");
  const dockOpen = flow.ui.beat === "preview" ||
    flow.ui.beat === "answering_typing" || flow.ui.beat === "answering_submitting";
  const keyboardLayout = useKeyboardSafeLayout({
    dockRef,
    shellRef: shellRootRef,
    anchors: fitResult?.anchors ?? null,
    dockOpen,
    reportLift: debugEnabled,
  });

  const openMenu = flow.openMenu;
  const openMatchMenu = useCallback(() => {
    if (document.activeElement instanceof HTMLElement && dockRef.current?.contains(document.activeElement)) {
      document.activeElement.blur();
    }
    openMenu();
  }, [openMenu]);

  const handlePlayCasualFromDaily = useCallback(() => {
    setMode("casual");
    setDailyNotice(null);
    void prefsRepo.savePreferences({ lastMode: "casual" });
    void flow.startMatch("casual");
  }, [prefsRepo, flow]);

  const handleShareDailyResult = useCallback(() => {
    if (!todayDailyEntry) {
      return;
    }
    void flow.shareCustomText(formatDailyEntryShareText(todayDailyEntry));
  }, [todayDailyEntry, flow]);

  const syncEngineMute = useCallback((muted: boolean) => {
    try {
      soundEngine.setMuted(muted);
    } catch {
      // The sound preference remains usable if Web Audio is interrupted.
    }
  }, [soundEngine]);

  useEffect(() => {
    syncEngineMute(prefsHydrated ? isMuted : true);
  }, [syncEngineMute, prefsHydrated, isMuted]);

  useEffect(() => soundEngine.attachAudioUnlockListeners(), [soundEngine]);

  useEffect(() => {
    const root = shellRootRef.current;
    if (!root || !prefsHydrated || isMuted) {
      return;
    }
    return attachUiTapListener(root, soundEngine);
  }, [soundEngine, prefsHydrated, isMuted]);

  // Sync theme state to procedural audio engine (Christmas chime iff theme === "christmas")
  useEffect(() => {
    soundEngine.setTheme(theme);
  }, [soundEngine, theme]);

  // Hydrate local Daily progress on mount
  useEffect(() => {
    let cancelled = false;

    void dailyProgressRepo.getProgress().then((progress) => {
      if (cancelled) {
        return;
      }
      setDailyProgress(progress);
    });

    return () => {
      cancelled = true;
    };
  }, [dailyProgressRepo]);

  // The wallet: the last known copy at once, then the server's.
  useEffect(() => {
    void (async () => {
      const cached = walletRepo.getCachedWallet?.() ?? null;
      if (cached) applyWallet(cached);
      await refreshWallet();
    })().catch(() => {
      // The Gacha page offers another try; everything else works with the last copy.
    });
  }, [walletRepo, applyWallet, refreshWallet]);

  // Another tab changed the coins, the Daily result or the sound setting.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === WALLET_CACHE_STORAGE_KEY) {
        const changed = walletRepo.getCachedWallet?.();
        if (changed) applyWallet(changed);
      } else if (event.key === LOCAL_DAILY_PROGRESS_STORAGE_KEY) {
        void dailyProgressRepo.getProgress().then(setDailyProgress);
      } else if (event.key === LOCAL_PREFERENCES_STORAGE_KEY) {
        void prefsRepo.getPreferences().then((prefs) => setIsMuted(prefs.isMuted));
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [walletRepo, applyWallet, dailyProgressRepo, prefsRepo]);

  useEffect(() => () => {
    dailyStatusRequestRef.current += 1;
    lastDailyStatusDateRef.current = null;
  }, [refreshDailyStatus]);

  // Fetch on mount and after midnight on the server-aligned clock.
  useEffect(() => {
    if (activeDailyDateUtc !== lastDailyStatusDateRef.current) {
      void refreshDailyStatus(activeDailyDateUtc);
    }
  }, [activeDailyDateUtc, refreshDailyStatus]);

  // Smooth 600ms tick-up of top-bar Krill Coins after match completion (instant on reducedMotion)
  useEffect(() => {
    if (!walletHydratedRef.current) {
      return;
    }
    const startVal = displayedKrillCoinsRef.current;
    const targetVal = krillCoins;
    if (startVal === targetVal) {
      return;
    }
    if (effectiveReducedMotion || targetVal < startVal) {
      const snap = window.setTimeout(() => {
        displayedKrillCoinsRef.current = targetVal;
        setDisplayedKrillCoins(targetVal);
      }, 0);
      return () => window.clearTimeout(snap);
    }

    const startTime = performance.now();
    const duration = MATCH_UI_TIMING.totalCountUpMs;
    let rafId = 0;

    const tick = (now: number) => {
      // The frame's timestamp can be older than startTime.
      const t = Math.max(0, Math.min(1, (now - startTime) / duration));
      const eased = 1 - Math.pow(1 - t, 3);
      const value = Math.round(startVal + (targetVal - startVal) * eased);
      displayedKrillCoinsRef.current = value;
      setDisplayedKrillCoins(value);
      if (t < 1) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [krillCoins, effectiveReducedMotion]);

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
      const enable = window.setTimeout(() => {
        setDebugEnabled(true);
        setSafeZones(params.get("zones") === "1");
      }, 0);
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
      if (!soundPreferenceChangedRef.current) {
        setIsMuted(prefs.isMuted);
        setPrefsHydrated(true);
      }
      setGoalSkinId(prefs.goalSkinId ?? null);
      setQuickReveal(prefs.quickReveal ?? false);
      if (
        !walletHydratedRef.current &&
        prefs.equippedSkinId &&
        SKIN_ROSTER.some((s) => s.id === prefs.equippedSkinId)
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
    const next = !isMuted;
    soundPreferenceChangedRef.current = true;
    syncEngineMute(next);
    setIsMuted(next);
    setPrefsHydrated(true);
    void prefsRepo.savePreferences({ isMuted: next });
  }, [isMuted, prefsRepo, syncEngineMute]);

  const handleSelectSkin = useCallback(
    (skin: SkinDefinition) => {
      if (skin.id === selectedSkinId) return;
      setSelectedSkinId(skin.id);
      const request = ++equipRequestRef.current;
      equipsInFlightRef.current += 1;
      void walletRepo.equipSkin(skin.id)
        .then((next) => {
          equipsInFlightRef.current -= 1;
          if (equipRequestRef.current === request) applyWallet(next);
        })
        .catch(() => {
          equipsInFlightRef.current -= 1;
          if (equipRequestRef.current !== request) return;
          showToast("That skin could not be saved. Try again.");
          setSelectedSkinId(wallet?.equippedSkinId ?? selectedSkinId);
        });
    },
    [walletRepo, applyWallet, selectedSkinId, wallet, showToast]
  );

  const handleSelectGoal = useCallback((skinId: string | null) => {
    setGoalSkinId(skinId);
    void prefsRepo.savePreferences({ goalSkinId: skinId });
  }, [prefsRepo]);

  const handleToggleQuickReveal = useCallback(() => {
    setQuickReveal(!quickReveal);
    void prefsRepo.savePreferences({ quickReveal: !quickReveal });
  }, [prefsRepo, quickReveal]);

  const soundOn = prefsHydrated && !isMuted;
  const handleTunnelCue = useCallback((cue: TunnelCue) => {
    if (soundOn) playTunnelCue(soundEngine, cue);
  }, [soundOn, soundEngine]);
  const handleShardsShown = useCallback(() => {
    if (soundOn) soundEngine.play("shard_chime");
  }, [soundOn, soundEngine]);

  const handleWalletDevAction = useCallback((action: WalletDevAction) => {
    void walletRepo.runDevAction?.(action)
      .then(applyWallet)
      .catch(() => showToast("Wallet tools are off on this server."));
  }, [walletRepo, applyWallet, showToast]);

  const handleDebugPreviewAnimation = useCallback(
    (animationId: GoalAnimationId) => {
      const meta = GOAL_ANIMATIONS[animationId];
      const outcome = meta.outcome;
      const basePoints = GOAL_OUTCOME_TOKENS[outcome].points;
      const { skinBonusPoints } = calculateScoreBreakdown(mode, basePoints, equippedSkin);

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

  const celebrationTimerRef = useRef<number | null>(null);
  const endCelebration = useCallback(() => {
    if (celebrationTimerRef.current !== null) window.clearTimeout(celebrationTimerRef.current);
    celebrationTimerRef.current = null;
    stageDispatch({ type: "RESET_STAGE" });
    setCelebrating(null);
  }, [stageDispatch]);
  // After the stage has the skin on: a child's effects run before these.
  useEffect(() => {
    if (!celebrating) return;
    stageDispatch({
      type: "PLAY_ANIMATION",
      animationId: CELEBRATION_CLIP,
      outcome: "screamer",
      pointsAwarded: 0,
      skinBonusPoints: 0,
    });
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") endCelebration();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [celebrating, stageDispatch, endCelebration]);
  useEffect(() => () => {
    if (celebrationTimerRef.current !== null) window.clearTimeout(celebrationTimerRef.current);
  }, []);
  const handleCelebrate = useCallback((skin: SkinDefinition) => {
    setTrySkinId(skin.id);
    setCelebrating(skin);
  }, []);
  const openTab = useCallback((tab: NavTabId) => {
    if (celebrating) endCelebration();
    if (tab !== "locker_room") setTrySkinId(null);
    setActiveTab(tab);
    // Coins from a match that could not be paid at once arrive when the wallet is read.
    if (tab === "gacha" || tab === "locker_room") void refreshWallet().catch(() => {});
  }, [celebrating, endCelebration, refreshWallet]);

  const receiveMatchStageEvent = flow.handleStageAnimationEvent;
  const handleStageAnimationEvent = useCallback(
    (event: StageAnimationEvent) => {
      if (celebrating) {
        if (event.animationId !== CELEBRATION_CLIP) return;
        if (event.type === "touch") handleSoundEvent({ type: "ball_touch" });
        else if (event.type === "contact") handleSoundEvent({ type: "kick_contact", outcome: "screamer" });
        else if (event.type === "impact") handleSoundEvent({ type: "goal", tier: "screamer" });
        else if (event.type === "cue" && event.cueId) handleSoundEvent({ type: "stage_cue", cueId: event.cueId, tier: "screamer" });
        else if (event.type === "complete") {
          celebrationTimerRef.current = window.setTimeout(endCelebration, CELEBRATION_TAIL_MS);
        }
        return;
      }
      receiveMatchStageEvent(event);
      const pending = pendingDebugAnimRef.current;
      if (!pending || pending.animationId !== event.animationId) {
        return;
      }
      // ?debug=1 audition: stage-clock touch/kick SFX for previewed clips, plus an event log
      // (sim ms vs dispatch time) used to verify SFX stay locked to the stage events.
      if (event.type === "touch" || event.type === "contact") {
        const playback = getStagePlayback();
        const log = ((window as unknown as { __fkStageEventLog?: unknown[] }).__fkStageEventLog ??= []);
        log.push({
          type: event.type,
          animationId: event.animationId,
          authoredMs: event.type === "touch" ? event.touchAtMs : event.contactAtMs,
          simMs: playback?.status === "playing" ? playback.elapsedMs : null,
          perfMs: performance.now(),
        });
        handleSoundEvent(
          event.type === "touch"
            ? { type: "ball_touch" }
            : { type: "kick_contact", outcome: pending.outcome }
        );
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
    [celebrating, endCelebration, receiveMatchStageEvent, getStagePlayback, handleSoundEvent]
  );

  const matchBanner = flow.ui.beat === "reveal_playing" || flow.ui.beat === "reveal_holding"
    ? flow.engine.lastResult : null;
  const visibleBanner = shellMode === "match" ? matchBanner : shellMode === "lobby" ? debugBanner : null;
  const banner = useExitPresence(visibleBanner, 160);
  const strikerMaxWidth = (fitResult?.anchors.parLeftX ?? 0) - 32;
  const stageStrikerFits = strikerMaxWidth >= 200;
  const openLockerRoom = () => openTab("locker_room");
  // A match keeps the skin it started with, also when another tab changes clothes.
  const stageSkin = celebrating ?? (isInMatch ? flow.engine.equippedSkin : null) ?? equippedSkin;
  const clockRunning = dockOpen;
  const showDebugControls = shellMode === "lobby" && flow.ui.beat === "lobby";

  useEffect(() => {
    if (!debugEnabled || !isInMatch) return;
    pendingDebugAnimRef.current = null;
    stageDispatch({ type: "SET_PAUSED", paused: false });
  }, [debugEnabled, isInMatch, stageDispatch]);

  const resetDebugStage = () => {
    pendingDebugAnimRef.current = null;
    setDebugBanner(null);
    stageDispatch({ type: "RESET_STAGE" });
  };

  return (
    <div
      ref={shellRootRef}
      className="fixed inset-0 bg-canvas text-fg"
      data-shell-mode={shellMode}
    >
      <PixelStadiumStage
        ref={stageRef}
        theme={theme}
        reducedMotion={effectiveReducedMotion}
        equippedSkinId={stageSkin.id}
        equippedRig={stageSkin.rig}
        skinDisplayName={stageSkin.name}
        layoutInsets={readStageLayoutInsets}
        paused={shellMode === "page"}
        reportFps={debugEnabled}
        onStateChange={debugEnabled ? setStageState : undefined}
        onFitChange={handleFitChange}
        onAnimationEvent={handleStageAnimationEvent}
        onContact={flow.handleStageContact}
      />

      <div className="stage-overlay" aria-hidden={shellMode === "page" || undefined}>
        {banner && fitResult?.constraints.p2 ? (
          <StageBanner
            outcome={banner.outcome}
            animationId={banner.animationId}
            bannerK={fitResult.bannerK}
            visible={visibleBanner !== null}
            upgraded={"upgradedFromTier" in banner && banner.upgradedFromTier !== undefined}
          />
        ) : null}
        {shellMode === "match" && flow.ui.kickoffPlateVisible ? <KickOffPlate visible /> : null}
        {shellMode === "lobby" && stageStrikerFits ? (
          <EquippedStrikerPlate
            skin={equippedSkin}
            mode={mode}
            variant="stage-left"
            maxWidthPx={strikerMaxWidth}
            onPress={openLockerRoom}
          />
        ) : null}
        {debugEnabled && safeZones && fitResult && shellMode !== "page" ? (
          <StageSafeZones fit={fitResult} />
        ) : null}
      </div>

      <TopBar
        variant={isInMatch ? "match" : "nav"}
        compact={keyboardLayout.isKeyboardOpen}
        match={(
          <MatchHud
            mode={flow.engine.mode}
            promptIndex={flow.engine.currentPromptIndex}
            totalPrompts={flow.engine.totalPrompts}
            shots={flow.hudShots}
            baseScore={flow.hudBaseScore}
            skinBonusScore={flow.hudSkinBonusScore}
            skinBonusActive={flow.engine.skinBonusActive}
            compact={keyboardLayout.isKeyboardOpen}
            krillCoins={krillCoins}
            onOpenMenu={openMatchMenu}
            theme={theme}
            isMuted={isMuted}
            motionPref={motionPref}
            effectiveReducedMotion={effectiveReducedMotion}
            onToggleTheme={handleToggleTheme}
            onToggleSound={handleToggleSound}
            onCycleMotion={handleCycleMotion}
          />
        )}
        nav={(
          <div className="flex h-full min-w-0 items-center justify-between gap-2">
            {/* Wordmark (letter-spacing: 0 — never tracking-wide on Jersey 10) */}
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="font-display wordmark-shadow truncate text-display-1 text-gold uppercase lg:text-display-2">
                FOOTBALL KRILLION
              </span>
            </div>

            {/* Desktop Primary Navigation (lg+) */}
            <nav
              aria-label="Primary navigation"
              className="hidden items-center gap-1 lg:landscape:flex"
            >
              {NAV_TABS.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => openTab(tab.id)}
                    aria-current={isActive ? "page" : undefined}
                    data-sfx="tap"
                    className={`tactile-press inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-control border px-2.5 text-sm lg:px-3.5 font-semibold ${
                      isActive
                        ? "border-gold bg-raised text-gold"
                        : "border-transparent text-fg-secondary hover:bg-overlay hover:text-fg"
                    }`}
                  >
                    <Icon className="hidden h-4 w-4 shrink-0 lg:block" aria-hidden="true" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </nav>

            {/* Right HUD Controls: Krill Coins + Theme + Sound + Reduce Motion */}
            <div className="flex items-center gap-1.5 sm:gap-2">
              <div
                className="notch-chip inline-flex items-center gap-1 border border-line-strong bg-raised px-1.5 py-0.5"
                title="Krill Coins"
                data-testid="header-krill-coins"
              >
                <KrillIcon className="h-4 w-4 shrink-0" />
                <span className="tabular font-display text-display-1 text-krill">
                  {displayedKrillCoins.toLocaleString("en-US")}
                </span>
              </div>

              <button
                type="button"
                onClick={handleToggleTheme}
                aria-pressed={theme === "christmas"}
                aria-label={`Winter Krillion theme: ${theme === "christmas" ? "On" : "Off"}`}
                title="Winter Krillion theme"
                data-sfx="tap"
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
                data-sfx="none"
                data-testid="header-sound-toggle"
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
                data-sfx="tap"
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
      />

      <main>
        {celebrating && shellMode === "celebration" ? (
          <div className="celebration-plate" data-testid="celebration-plate">
            <p className="min-w-0 truncate text-sm font-semibold text-fg">
              {celebrating.name} · <span className="text-gold">{celebrationName(celebrating) ?? "Celebration"}</span>
            </p>
            <button type="button" onClick={endCelebration} data-sfx="tap" className="btn btn-secondary">
              <span className="btn-face h-11 px-3 text-sm">Back to Locker Room</span>
            </button>
          </div>
        ) : shellMode !== "page" ? (
          <MatchScreen
            flow={flow}
            selectedMode={mode}
            onSelectMode={handleSelectMode}
            equippedSkin={equippedSkin}
            krillCoins={krillCoins}
            dailyDateUtc={activeDailyDateUtc}
            dailyNumber={utcClock.dailyNumber}
            dailyResetAtIso={utcClock.nextResetAtUtcIso}
            dailyNow={nowFn}
            dailyClockOffsetMs={utcClock.offsetMs}
            dailyCompletedEntry={todayDailyEntry}
            dailyInProgress={dailyInProgress}
            dailyStreak={dailyStreak}
            dailySummaryStreak={
              flow.engine.summary?.mode === "daily"
                ? {
                    current: dailyStreak.current,
                    best: dailyStreak.best,
                    isNewBest: lastDailyNewBest,
                  }
                : null
            }
            dailyNotice={dailyNotice}
            onPlayCasualFromDaily={handlePlayCasualFromDaily}
            onShareDailyResult={handleShareDailyResult}
            reducedMotion={effectiveReducedMotion}
            dockRef={dockRef}
            shellRef={shellRootRef}
            viewportLayout={keyboardLayout}
            lobbyStriker={(
              <div className={`lobby-striker ${stageStrikerFits ? "lobby-striker--hide-on-landscape" : ""}`}>
                <EquippedStrikerPlate skin={equippedSkin} mode={mode} variant="panel" onPress={openLockerRoom} />
              </div>
            )}
            isPracticeBuild={
              isSyntheticCatalogFallback ||
              flow.engine.prompts.some((p) => Boolean(p.isSyntheticFixture))
            }
            onToast={showToast}
          />
        ) : activeTab === "locker_room" ? (
          <div key="locker_room" className="shell-page shell-page--locker">
            <LockerRoomPreview
              skins={SKIN_ROSTER}
              equippedSkin={equippedSkin}
              ownedSkinIds={wallet?.ownedSkinIds ?? null}
              onSelectSkin={handleSelectSkin}
              onCelebrate={handleCelebrate}
              onOpenGacha={() => openTab("gacha")}
              initialTrySkinId={trySkinId}
              filter={lockerFilter}
              onFilterChange={setLockerFilter}
              onBack={() => openTab("play")}
              theme={theme}
              reducedMotion={effectiveReducedMotion}
            />
          </div>
        ) : activeTab === "gacha" ? (
          <div key="gacha" className="shell-page shell-page--tunnel">
            <GachaPage
              skins={SKIN_ROSTER}
              banner={ALL_STAR_MIX}
              wallet={wallet}
              walletRepo={walletRepo}
              onWalletChange={applyWallet}
              onReloadWallet={refreshWallet}
              onEquip={handleSelectSkin}
              goalSkinId={goalSkinId}
              onSelectGoal={handleSelectGoal}
              quickReveal={quickReveal}
              onToggleQuickReveal={handleToggleQuickReveal}
              theme={theme}
              reducedMotion={effectiveReducedMotion}
              onCue={handleTunnelCue}
              onShards={handleShardsShown}
            />
          </div>
        ) : (
          <div className="shell-page">
            <div className="mx-auto w-full max-w-[720px] lg:max-w-[1200px]">
              <LeaderboardPreview matchRepo={matchRepo} refreshKey={leaderboardRefreshKey} />
            </div>
          </div>
        )}
      </main>

      {/* It drives the stage, which a page covers, and it would sit on the Back button. */}
      {debugEnabled && shellMode !== "page" ? (
        <StageDebugDrawer
          fit={fitResult}
          liftPx={keyboardLayout.liftPx}
          stageState={stageState}
          canPreview={showDebugControls}
          theme={theme}
          reducedMotion={effectiveReducedMotion}
          safeZones={safeZones}
          onToggleSafeZones={() => setSafeZones((shown) => !shown)}
          onToggleTheme={handleToggleTheme}
          onToggleMotion={() => handleSelectMotion(effectiveReducedMotion ? "full" : "reduce")}
          onTogglePause={() => stageDispatch({ type: "SET_PAUSED", paused: !stageState.isPaused })}
          onReset={resetDebugStage}
          onPreview={handleDebugPreviewAnimation}
          onWalletAction={walletRepo.runDevAction ? handleWalletDevAction : undefined}
        />
      ) : null}

      {/* ---------- Match Menu Sheet ---------- */}
      <MatchMenuSheet
        open={flow.ui.menuOpen}
        mode={flow.engine.mode}
        clockRunning={clockRunning}
        krillCoins={krillCoins}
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
          className="fixed inset-x-0 bottom-0 z-[var(--z-nav)] border-t border-line bg-surface lg:landscape:hidden"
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
                  onClick={() => openTab(tab.id)}
                  aria-current={isActive ? "page" : undefined}
                  data-sfx="tap"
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

function StageSafeZones({ fit }: { readonly fit: StageCoverFitResult }) {
  const { anchors, cssScale } = fit;
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0" data-testid="stage-safe-zones">
      <div className="absolute border border-gold" style={{
        top: anchors.y160,
        left: anchors.parLeftX,
        width: anchors.parRightX - anchors.parLeftX,
        height: anchors.y356 - anchors.y160,
      }} />
      <div className="absolute left-1/2 -translate-x-1/2 border border-emerald" style={{
        top: anchors.y178,
        width: STAGE_ANSWERING_RECT.width * cssScale,
        height: anchors.y230 - anchors.y178,
      }} />
      <div className="absolute inset-x-0 border border-frost" style={{
        top: "calc(var(--fk-hud-bottom) + 8px)",
        bottom: `calc(100% - ${anchors.y160 - 4}px)`,
      }} />
      <div className="absolute inset-x-0 bottom-0 border-t border-danger" style={{
        height: "calc(var(--fk-safe-bottom) + var(--fk-dock-gap) + var(--fk-dock-card-budget))",
      }} />
      <div className="absolute inset-x-0 bottom-0 border-t border-dashed border-danger" style={{
        height: "calc(var(--fk-safe-bottom) + var(--fk-dock-gap) + var(--fk-pill-h) + 8px)",
      }} />
    </div>
  );
}
