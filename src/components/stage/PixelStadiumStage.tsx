"use client";

import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import type { GoalOutcome, ThemeId } from "@/contracts/game";
import type { ModularSpriteRigSpec } from "@/contracts/skins";
import {
  DEFAULT_STAGE_VIEWPORT_CONFIG,
  INITIAL_STAGE_STATE,
  type StageCommand,
  type StageState,
} from "@/contracts/stage";
import {
  StadiumStageController,
  fitStageCanvas,
  type StageFitResult,
} from "@/engine/stage";
import { GOAL_OUTCOME_TOKENS } from "@/ui/tokens";

export interface StageOverlayBanner {
  readonly outcome: GoalOutcome;
  readonly bannerTitle: string;
  readonly animationLabel: string;
  readonly basePoints: number;
  readonly skinBonusPoints: number;
}

export interface PixelStadiumStageHandle {
  dispatch(command: StageCommand): void;
}

export interface PixelStadiumStageProps {
  readonly theme: ThemeId;
  readonly reducedMotion: boolean;
  readonly equippedSkinId: string | null;
  readonly equippedRig: ModularSpriteRigSpec | null;
  readonly skinDisplayName?: string;
  readonly overlayBanner?: StageOverlayBanner | null;
  readonly onStateChange?: (state: StageState) => void;
  readonly onFitChange?: (fit: StageFitResult) => void;
}

export const PixelStadiumStage = forwardRef<
  PixelStadiumStageHandle,
  PixelStadiumStageProps
>(function PixelStadiumStage(
  {
    theme,
    reducedMotion,
    equippedSkinId,
    equippedRig,
    skinDisplayName,
    overlayBanner,
    onStateChange,
    onFitChange,
  },
  ref
) {
  const bezelRef = useRef<HTMLDivElement | null>(null);
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<StadiumStageController | null>(null);

  const [stageState, setStageState] = useState<StageState>({
    ...INITIAL_STAGE_STATE,
    theme,
    equippedSkinId,
  });
  const [bootNonce, setBootNonce] = useState(0);

  const onStateChangeRef = useRef(onStateChange);
  const onFitChangeRef = useRef(onFitChange);
  useEffect(() => {
    onStateChangeRef.current = onStateChange;
    onFitChangeRef.current = onFitChange;
  }, [onStateChange, onFitChange]);

  const initialPropsRef = useRef({
    theme,
    reducedMotion,
    equippedSkinId,
    equippedRig,
  });

  const applyIntegerFit = useCallback(() => {
    const bezel = bezelRef.current;
    const canvas = controllerRef.current?.getCanvas();
    if (!bezel || !canvas) {
      return;
    }
    const rect = bezel.getBoundingClientRect();
    const fit = fitStageCanvas(canvas, rect, {
      dpr: window.devicePixelRatio || 1,
      logicalWidth: DEFAULT_STAGE_VIEWPORT_CONFIG.logicalWidth,
      logicalHeight: DEFAULT_STAGE_VIEWPORT_CONFIG.logicalHeight,
      freezeIfInputFocused: true,
    });
    if (fit) {
      onFitChangeRef.current?.(fit);
    }
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      dispatch(command: StageCommand) {
        controllerRef.current?.dispatch(command);
      },
    }),
    []
  );

  // Mount & cleanly destroy PixiJS v8 controller (React 19 StrictMode safe)
  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) {
      return;
    }

    let cancelled = false;
    const initSnapshot = initialPropsRef.current;
    const controller = new StadiumStageController({
      theme: initSnapshot.theme,
      reducedMotion: initSnapshot.reducedMotion,
      equippedSkinId: initSnapshot.equippedSkinId,
      equippedRig: initSnapshot.equippedRig,
      pauseOnHidden: DEFAULT_STAGE_VIEWPORT_CONFIG.pauseOnHidden,
      onStateChange: (next) => {
        if (cancelled) {
          return;
        }
        setStageState(next);
        onStateChangeRef.current?.(next);
      },
    });
    controllerRef.current = controller;

    void controller.init(host).then((canvas) => {
      if (cancelled || !canvas) {
        return;
      }
      applyIntegerFit();
    });

    return () => {
      cancelled = true;
      controller.destroy();
      if (controllerRef.current === controller) {
        controllerRef.current = null;
      }
    };
  }, [applyIntegerFit, bootNonce]);

  // Sync theme changes without reloading or remounting
  useEffect(() => {
    initialPropsRef.current.theme = theme;
    controllerRef.current?.dispatch({ type: "SET_THEME", theme });
  }, [theme]);

  // Sync reducedMotion changes
  useEffect(() => {
    initialPropsRef.current.reducedMotion = reducedMotion;
    controllerRef.current?.dispatch({
      type: "SET_REDUCED_MOTION",
      reducedMotion,
    });
  }, [reducedMotion]);

  // Sync equipped modular striker rig
  useEffect(() => {
    initialPropsRef.current.equippedSkinId = equippedSkinId;
    initialPropsRef.current.equippedRig = equippedRig;
    if (equippedSkinId && equippedRig) {
      controllerRef.current?.dispatch({
        type: "SET_SKIN",
        skinId: equippedSkinId,
        rig: equippedRig,
      });
    }
  }, [equippedSkinId, equippedRig]);

  // Observe layout bezel size + DPR changes (never visualViewport resize)
  useEffect(() => {
    const bezel = bezelRef.current;
    if (!bezel) {
      return;
    }

    const observer = new ResizeObserver(() => {
      applyIntegerFit();
    });
    observer.observe(bezel);

    // Track DPR changes via matchMedia (resolution: Xdppx)
    let mediaQuery: MediaQueryList | null = null;
    const attachDprListener = () => {
      mediaQuery?.removeEventListener("change", onDprChange);
      if (typeof window.matchMedia !== "function") {
        return;
      }
      mediaQuery = window.matchMedia(
        `(resolution: ${window.devicePixelRatio || 1}dppx)`
      );
      mediaQuery.addEventListener("change", onDprChange);
    };
    const onDprChange = () => {
      applyIntegerFit();
      attachDprListener();
    };
    attachDprListener();

    return () => {
      observer.disconnect();
      mediaQuery?.removeEventListener("change", onDprChange);
    };
  }, [applyIntegerFit]);

  const outcomeToken = overlayBanner
    ? GOAL_OUTCOME_TOKENS[overlayBanner.outcome]
    : null;

  const ariaDescription = `64-bit pixel art stadium stage (${
    theme === "christmas" ? "Winter Krillion theme" : "Matchday Night theme"
  }), equipped striker ${skinDisplayName ?? "Default Striker"}, status ${stageState.phase}`;

  return (
    <div
      ref={bezelRef}
      role="img"
      aria-label={ariaDescription}
      className="relative aspect-video w-full overflow-hidden border border-line bg-canvas min-h-[180px] max-h-[36svh] sm:max-h-[45svh] lg:max-h-[calc(100dvh-180px)]"
    >
      {/* PixiJS canvas host — marginLeft & marginTop snapped to physical device pixels */}
      <div
        ref={canvasHostRef}
        className="relative z-0 h-full w-full"
        aria-hidden="true"
      />

      {/* Booting placeholder before WebGL resolves */}
      {!stageState.isReady && !stageState.errorMessage && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-canvas/85">
          <div className="notch-chip border border-line-strong bg-surface px-4 py-2 text-center">
            <p className="font-display text-display-1 tracking-wide text-gold uppercase">
              WARMING UP FLOODLIGHTS…
            </p>
            <p className="mt-0.5 text-xs text-fg-secondary">
              Initializing 320×180 64-bit WebGL stage
            </p>
          </div>
        </div>
      )}

      {/* Graceful WebGL failure fallback */}
      {stageState.errorMessage && (
        <div
          role="alert"
          className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-canvas/95 px-4 text-center"
        >
          <p className="font-display text-display-1 text-danger uppercase">
            STAGE RENDERER UNAVAILABLE
          </p>
          <p className="max-w-md text-sm text-fg-secondary">
            {stageState.errorMessage}
          </p>
          <button
            type="button"
            onClick={() => setBootNonce((n) => n + 1)}
            className="btn btn-secondary h-11 px-4 text-sm"
          >
            <span className="btn-face px-4">Retry WebGL Stage</span>
          </button>
        </div>
      )}

      {/* Goal / Miss Celebration Banner Overlay on WCAG-verified --fk-scrim plate (z-10) */}
      {overlayBanner && outcomeToken && (
        <div
          aria-live="polite"
          className="motion-move pointer-events-none absolute inset-x-0 top-3 z-10 flex justify-center px-3 sm:top-4"
        >
          <div
            className="notch-panel border px-4 py-2 text-center shadow-none"
            style={{
              backgroundColor: "var(--fk-scrim)",
              borderColor: outcomeToken.colorVar,
            }}
          >
            {/* 5-pip heat indicator (never color-only: docs/design-system.md §2.4) */}
            <div
              className="mb-1 flex items-center justify-center gap-1.5"
              aria-hidden="true"
            >
              {[1, 2, 3, 4, 5].map((pip) => (
                <span
                  key={pip}
                  className="inline-block h-1.5 w-1.5"
                  style={{
                    backgroundColor:
                      pip <= outcomeToken.pips
                        ? outcomeToken.colorVar
                        : "transparent",
                    border:
                      pip <= outcomeToken.pips
                        ? `1px solid ${outcomeToken.colorVar}`
                        : "1px solid var(--fk-border-strong)",
                  }}
                />
              ))}
            </div>

            <p
              className="font-display text-display-2 wordmark-shadow tracking-wide uppercase sm:text-display-3"
              style={{ color: outcomeToken.colorVar }}
            >
              {overlayBanner.bannerTitle}
            </p>

            <div className="mt-0.5 flex flex-wrap items-center justify-center gap-2 text-xs text-fg-secondary sm:text-sm">
              <span>{overlayBanner.animationLabel}</span>
              <span className="text-line-strong">·</span>
              <span className="tabular font-semibold text-fg">
                +{overlayBanner.basePoints} pts
              </span>
              {overlayBanner.skinBonusPoints > 0 && (
                <span className="tabular font-semibold text-emerald">
                  +{overlayBanner.skinBonusPoints} Skin bonus
                </span>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
});
