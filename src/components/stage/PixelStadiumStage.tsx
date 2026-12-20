"use client";

import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import type { ThemeId } from "@/contracts/game";
import type { ModularSpriteRigSpec } from "@/contracts/skins";
import {
  DEFAULT_STAGE_VIEWPORT_CONFIG,
  INITIAL_STAGE_STATE,
  type StageCommand,
  type StageLayoutInsets,
  type StageState,
} from "@/contracts/stage";
import {
  StadiumStageController,
  fitStageCoverCanvas,
  prefersSoftKeyboard,
  resolveStageLayoutInsets,
  type StageAnimationEvent,
  type StageContactEvent,
  type StageCoverFitResult,
  type StagePlayback,
} from "@/engine/stage";
import { resolveHybridDebugFlags } from "@/engine/stage/hybrid/hybridRollout";

export interface PixelStadiumStageHandle {
  dispatch(command: StageCommand): void;
  getPlayback(): StagePlayback;
}

export interface PixelStadiumStageProps {
  readonly theme: ThemeId;
  readonly reducedMotion: boolean;
  readonly equippedSkinId: string | null;
  readonly equippedRig: ModularSpriteRigSpec | null;
  readonly skinDisplayName?: string;
  readonly layoutInsets?: StageLayoutInsets | ((stage: HTMLElement, width: number, height: number) => StageLayoutInsets);
  readonly liftPx?: number;
  readonly paused?: boolean;
  /** Emit periodic FPS telemetry via onStateChange (default false; enable only in debug HUD). */
  readonly reportFps?: boolean;
  readonly onStateChange?: (state: StageState) => void;
  readonly onFitChange?: (fit: StageCoverFitResult) => void;
  readonly onAnimationEvent?: (event: StageAnimationEvent) => void;
  readonly onContact?: (event: StageContactEvent) => void;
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
    layoutInsets,
    liftPx,
    paused = false,
    reportFps = false,
    onStateChange,
    onFitChange,
    onAnimationEvent,
    onContact,
  },
  ref
) {
  const bezelRef = useRef<HTMLDivElement | null>(null);
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<StadiumStageController | null>(null);
  const lastFitRef = useRef<{ controller: StadiumStageController; key: string } | null>(null);
  const isBootingRef = useRef(false);

  const [stageState, setStageState] = useState<StageState>({
    ...INITIAL_STAGE_STATE,
    theme,
    equippedSkinId,
  });
  const [bootNonce, setBootNonce] = useState(0);

  const onStateChangeRef = useRef(onStateChange);
  const onFitChangeRef = useRef(onFitChange);
  const onAnimationEventRef = useRef(onAnimationEvent);
  const onContactRef = useRef(onContact);
  useEffect(() => {
    onStateChangeRef.current = onStateChange;
    onFitChangeRef.current = onFitChange;
    onAnimationEventRef.current = onAnimationEvent;
    onContactRef.current = onContact;
  }, [onStateChange, onFitChange, onAnimationEvent, onContact]);

  const initialPropsRef = useRef({
    theme,
    reducedMotion,
    equippedSkinId,
    equippedRig,
    reportFps,
    paused,
  });

  const layoutInsetsRef = useRef(layoutInsets);
  const prevLayoutInsetsRef = useRef(layoutInsets);
  useEffect(() => {
    layoutInsetsRef.current = layoutInsets;
  }, [layoutInsets]);

  const applyStageFit = useCallback(() => {
    const bezel = bezelRef.current;
    const controller = controllerRef.current;
    const canvas = controller?.getCanvas();
    if (!bezel || !controller || !canvas) {
      return;
    }
    const rect = bezel.getBoundingClientRect();
    const hasFitted = lastFitRef.current?.controller === controller;
    const configuredInsets = layoutInsetsRef.current;
    const insets = typeof configuredInsets === "function"
      ? configuredInsets(bezel, rect.width, rect.height)
      : configuredInsets ?? resolveStageLayoutInsets(rect.width, rect.height);
    const dpr = window.devicePixelRatio || 1;
    const key = JSON.stringify([rect.width, rect.height, dpr, insets]);
    if (hasFitted && lastFitRef.current?.key === key) return;

    const fit = fitStageCoverCanvas(canvas, rect, {
      dpr,
      insets,
      logicalWidth: DEFAULT_STAGE_VIEWPORT_CONFIG.logicalWidth,
      logicalHeight: DEFAULT_STAGE_VIEWPORT_CONFIG.logicalHeight,
      freezeIfInputFocused: hasFitted && prefersSoftKeyboard(),
    });
    if (fit) {
      lastFitRef.current = { controller, key };
      controller.setFitMode(fit);
      onFitChangeRef.current?.(fit);
    }
  }, []);

  useEffect(() => {
    if (prevLayoutInsetsRef.current === layoutInsets) {
      return;
    }
    prevLayoutInsetsRef.current = layoutInsets;
    applyStageFit();
  }, [layoutInsets, applyStageFit]);

  const handleRetryBoot = useCallback(() => {
    if (isBootingRef.current) {
      return;
    }
    isBootingRef.current = true;
    const bootingState: StageState = {
      ...INITIAL_STAGE_STATE,
      theme: initialPropsRef.current.theme,
      equippedSkinId: initialPropsRef.current.equippedSkinId,
    };
    setStageState(bootingState);
    onStateChangeRef.current?.(bootingState);
    setBootNonce((n) => n + 1);
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      dispatch(command: StageCommand) {
        controllerRef.current?.dispatch(command);
      },
      getPlayback() {
        return controllerRef.current?.getPlayback() ?? { status: "unavailable" };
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
    isBootingRef.current = true;
    const initSnapshot = initialPropsRef.current;
    // PB05c QA only: `/?debug=1&hybrid=all` (or `hybrid=<ids>`) routes clips to the hybrid
    // director; ignored without `debug=1`. The rollout set `HYBRID_CLIPS` is empty.
    const hybridFlags = resolveHybridDebugFlags(
      typeof window === "undefined" ? "" : window.location.search
    );
    const controller = new StadiumStageController({
      hybridClips: hybridFlags.override,
      hybridDebugOverlay: hybridFlags.overlay,
      theme: initSnapshot.theme,
      reducedMotion: initSnapshot.reducedMotion,
      equippedSkinId: initSnapshot.equippedSkinId,
      equippedRig: initSnapshot.equippedRig,
      pauseOnHidden: DEFAULT_STAGE_VIEWPORT_CONFIG.pauseOnHidden,
      reportFps: initSnapshot.reportFps,
      onStateChange: (next) => {
        if (cancelled) {
          return;
        }
        if (next.isReady || next.errorMessage !== null) {
          isBootingRef.current = false;
        }
        setStageState((prev) =>
          prev.phase === next.phase &&
          prev.isReady === next.isReady &&
          prev.errorMessage === next.errorMessage
            ? prev
            : next
        );
        onStateChangeRef.current?.(next);
      },
      onAnimationEvent: (event) => {
        if (cancelled) {
          return;
        }
        onAnimationEventRef.current?.(event);
      },
      onContact: (event) => {
        if (cancelled) {
          return;
        }
        onContactRef.current?.(event);
      },
    });
    controllerRef.current = controller;
    if (initSnapshot.paused) controller.dispatch({ type: "SET_PAUSED", paused: true });

    void controller.init(host).then((canvas) => {
      if (cancelled) {
        return;
      }
      isBootingRef.current = false;
      if (!canvas) {
        return;
      }
      applyStageFit();
    });

    return () => {
      cancelled = true;
      isBootingRef.current = false;
      if (lastFitRef.current?.controller === controller) lastFitRef.current = null;
      controller.destroy();
      if (controllerRef.current === controller) {
        controllerRef.current = null;
      }
    };
  }, [applyStageFit, bootNonce]);

  // Sync debug FPS reporting without remounting the WebGL stage
  useEffect(() => {
    initialPropsRef.current.reportFps = reportFps;
    controllerRef.current?.setReportFps(reportFps);
  }, [reportFps]);

  useEffect(() => {
    if (initialPropsRef.current.paused !== paused) {
      initialPropsRef.current.paused = paused;
      controllerRef.current?.dispatch({ type: "SET_PAUSED", paused });
    }
  }, [paused]);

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

  // Refit after keyboard focus ends, including when only the visual viewport changes.
  useEffect(() => {
    const bezel = bezelRef.current;
    if (!bezel) {
      return;
    }

    const observer = new ResizeObserver(() => {
      applyStageFit();
    });
    observer.observe(bezel);

    const viewport = window.visualViewport;
    let refitFrame: number | null = null;
    const scheduleRefit = () => {
      if (refitFrame !== null) {
        return;
      }
      refitFrame = window.requestAnimationFrame(() => {
        refitFrame = null;
        applyStageFit();
      });
    };
    document.addEventListener("focusout", scheduleRefit);
    window.addEventListener("orientationchange", scheduleRefit);
    viewport?.addEventListener("resize", scheduleRefit);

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
      applyStageFit();
      attachDprListener();
    };
    attachDprListener();

    return () => {
      observer.disconnect();
      document.removeEventListener("focusout", scheduleRefit);
      window.removeEventListener("orientationchange", scheduleRefit);
      viewport?.removeEventListener("resize", scheduleRefit);
      if (refitFrame !== null) {
        window.cancelAnimationFrame(refitFrame);
      }
      mediaQuery?.removeEventListener("change", onDprChange);
    };
  }, [applyStageFit]);

  const ariaDescription = `64-bit pixel art stadium stage (${
    theme === "christmas" ? "Winter Krillion theme" : "Matchday Night theme"
  }), equipped striker ${skinDisplayName ?? "Default Striker"}, status ${stageState.phase}`;

  const stageTransform =
    typeof liftPx === "number"
      ? `translate3d(0, calc(var(--fk-vv-top, 0px) - ${liftPx}px), 0)`
      : "translate3d(0, calc(var(--fk-vv-top, 0px) - var(--fk-stage-lift, 0px)), 0)";

  return (
    <div
      ref={bezelRef}
      role="img"
      aria-label={ariaDescription}
      data-testid="pixel-stadium-stage"
      className="stage-layer pointer-events-none fixed inset-0 z-[var(--z-stage,0)] overflow-hidden bg-canvas"
      style={{ transform: stageTransform }}
    >
      {/* PixiJS canvas host — left/top snapped to physical device pixels */}
      <div
        ref={canvasHostRef}
        className="relative z-0 h-full w-full"
        aria-hidden="true"
      />

      {/* Booting placeholder before WebGL resolves */}
      {!stageState.isReady && !stageState.errorMessage && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-canvas/85">
          <div className="notch-chip border border-line-strong bg-surface px-4 py-2 text-center">
            <p className="font-display text-display-1 text-gold uppercase">
              WARMING UP FLOODLIGHTS…
            </p>
            <p className="mt-0.5 text-xs text-fg-secondary">
              Initializing 640×360 64-bit WebGL stage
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
            onClick={handleRetryBoot}
            className="btn btn-secondary pointer-events-auto h-11 px-4 text-sm"
          >
            <span className="btn-face px-4">Retry WebGL Stage</span>
          </button>
        </div>
      )}

    </div>
  );
});
