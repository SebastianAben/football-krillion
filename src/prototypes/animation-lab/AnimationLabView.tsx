"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import { ArcadeABView } from "./arcadeAB/ArcadeABView";
import { HybridProductionTab } from "./HybridProductionTab";
import {
  LAB_DURATION_MS,
  LAB_LOGICAL_HEIGHT,
  LAB_LOGICAL_WIDTH,
  type LabActionId,
  type LabCadenceMode,
  type LabOptionId,
  type LabPanelDiagnostics,
  type LabPlaybackState,
  type LabSkinId,
  type LabSpeedMultiplier,
  type LabStageHandle,
} from "./types";

const FRAME_MS = 1000 / 60;

/** "hybrid_production" mounts the real production stage (PB05c S5); the others are the PoC views. */
type LabViewMode = "arcade" | "side_by_side" | "ab_blink" | "hybrid_production";
const INITIAL_STATE: LabPlaybackState = {
  action: "curler",
  skin: "human_10",
  timeMs: 0,
  durationMs: LAB_DURATION_MS,
  playing: true,
  loop: true,
  speed: 1,
  cadence: "stepped_12",
  dollyCamera: false,
  reducedMotion: false,
  blinkOverlay: false,
};

const ACTIONS = [
  { value: "curler", label: "Curler Kick (Outside Box)" },
  { value: "bicycle", label: "Bicycle Kick (Screamer)" },
] as const;
const SKINS = [
  { value: "human_10", label: "Human #10" },
  { value: "bear_9", label: "Grizzly Bear #9" },
] as const;
const CADENCES = [
  { value: "stepped_12", label: "12 FPS Stepped (Dead Cells)" },
  { value: "smooth_60", label: "60 FPS Smooth" },
] as const;
const SPEEDS = [
  { value: 0.25, label: "0.25×" },
  { value: 0.5, label: "0.5×" },
  { value: 1, label: "1×" },
] as const;
const CAMERAS = [
  { value: "locked", label: "Locked 7.7m (Fair)" },
  { value: "dolly", label: "Dolly Zoom" },
] as const;
const MOTION = [
  { value: "off", label: "Off" },
  { value: "on", label: "On" },
] as const;

const STAGE_TITLES = {
  option_a: "2D Keyframe Sprite Sheet + Smear",
  option_b: "3D Cel-Shaded → 64-Bit Pixel",
  ab_blink: "A/B Blink",
} satisfies Record<LabOptionId, string>;

type StageHandles = Partial<Record<LabOptionId, LabStageHandle>>;
type StageDiagnostics = Partial<Record<LabOptionId, LabPanelDiagnostics>>;

function timeLabel(timeMs: number) {
  return String(Math.round(timeMs)).padStart(4, "0");
}

interface StagePanelProps {
  readonly option: LabOptionId;
  readonly cadence: LabCadenceMode;
  readonly diagnostics?: LabPanelDiagnostics;
  readonly playback: RefObject<LabPlaybackState>;
  readonly registerStage: (option: LabOptionId, handle: LabStageHandle) => () => void;
  readonly onDiagnostics: (diagnostics: LabPanelDiagnostics) => void;
}

function StagePanel({
  option,
  cadence,
  diagnostics,
  playback,
  registerStage,
  onDiagnostics,
}: StagePanelProps) {
  const host = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");

  useEffect(() => {
    const container = host.current;
    if (!container) return;

    // An isolated host keeps a late mount from attaching to the next viewport.
    const mountHost = document.createElement("div");
    mountHost.className = "size-full [&_canvas]:block [&_canvas]:size-full [&_canvas]:[image-rendering:pixelated]";
    container.append(mountHost);

    let active = true;
    let unregister: (() => void) | undefined;

    async function mount() {
      try {
        const { mountLabStage } = await import("@/prototypes/animation-lab");
        if (!active) return;

        const handle = await mountLabStage({
          host: mountHost,
          option,
          initialState: playback.current,
          onDiagnostics: (value: LabPanelDiagnostics) => {
            if (active) onDiagnostics(value);
          },
        });
        if (!active) {
          handle.destroy();
          return;
        }

        unregister = registerStage(option, handle);
        handle.updateState(playback.current);
        setStatus("ready");
      } catch {
        unregister?.();
        unregister = undefined;
        if (active) setStatus("failed");
      }
    }

    void mount();

    return () => {
      active = false;
      unregister?.();
      mountHost.remove();
    };
  }, [onDiagnostics, option, playback, registerStage]);

  const blinkSide = diagnostics?.activeBlinkSide;
  const optionLabel = option === "option_a" ? "OPTION A" : "OPTION B";
  const cadenceLabel = cadence === "stepped_12" ? "12 FPS Stepped" : "60 FPS Smooth";
  const badge = "inline-flex bg-raised px-2 py-0.5 text-xs font-semibold";
  const detailBadge = `${badge} notch-chip text-fg-secondary`;

  return (
    <article
      aria-labelledby={`lab-stage-${option}`}
      className={`min-w-0 border-t-2 bg-surface ${
        option === "option_a" ? "border-gold" : option === "option_b" ? "border-focus" : "border-line-strong"
      }`}
    >
      <header className="grid gap-1 px-3 py-2 min-[1280px]:min-h-[76px]">
        <h2 id={`lab-stage-${option}`} className="flex flex-wrap items-baseline gap-x-2 text-base leading-tight font-semibold">
          {option !== "ab_blink" && (
            <span className={option === "option_a" ? "text-gold" : "text-focus"}>
              {optionLabel} <span aria-hidden="true">·</span>
            </span>
          )}
          {STAGE_TITLES[option]}
        </h2>
        <div className="flex min-h-5 flex-wrap items-start gap-1">
          {option === "option_a" && diagnostics && (
            <>
              <span className={detailBadge}>{diagnostics.activeFrameLabel}</span>
              {!diagnostics.usingExternalSpriteSheet && (
                <span className={detailBadge}>Reference-baked 2D frames · image-gen 503</span>
              )}
            </>
          )}
          {option === "option_b" && (
            <>
              <span className={detailBadge}>{cadenceLabel}</span>
              <span className={`${detailBadge} tabular`}>
                Pose {diagnostics ? `${Math.round(diagnostics.effectivePoseTimeMs)}ms` : "—"}
              </span>
            </>
          )}
          {option === "ab_blink" && (
            <span className={`${badge} rounded-full ${blinkSide === "option_b" ? "text-focus" : "text-gold"}`}>
              {blinkSide ? `SHOWING: ${blinkSide === "option_a" ? "OPTION A" : "OPTION B"}` : "Waiting for stage"}
            </span>
          )}
        </div>
      </header>
      <div
        className="relative w-full overflow-hidden bg-canvas outline -outline-offset-1 outline-line"
        style={{ aspectRatio: `${LAB_LOGICAL_WIDTH} / ${LAB_LOGICAL_HEIGHT}` }}
      >
        <div ref={host} className="stage-canvas absolute inset-0" />
        {status !== "ready" && (
          <p
            role={status === "failed" ? "alert" : undefined}
            className="absolute inset-0 grid place-items-center bg-surface p-3 text-center text-sm text-fg-secondary"
          >
            {status === "failed" ? "Stage couldn’t start. Reload the page to try again." : "Loading stage…"}
          </p>
        )}
      </div>
    </article>
  );
}

const buttonClass = "min-h-10 rounded-control border border-line-strong bg-raised px-3 text-sm font-semibold text-fg hover:bg-overlay";

interface LabSelectProps<Value extends string | number> {
  readonly label: string;
  readonly value: Value;
  readonly options: ReadonlyArray<{ readonly value: Value; readonly label: string }>;
  readonly onChange: (value: Value) => void;
}

function LabSelect<Value extends string | number>({ label, value, options, onChange }: LabSelectProps<Value>) {
  return (
    <label className="grid min-w-0 gap-1 text-xs font-semibold tracking-wide text-fg-secondary uppercase">
      {label}
      <select
        className="min-h-10 w-full min-w-0 rounded-control border border-line-strong bg-raised px-2 text-base font-semibold tracking-normal text-fg normal-case"
        value={value}
        onChange={(event) => {
          const selected = options.find((option) => String(option.value) === event.target.value);
          if (selected) onChange(selected.value);
        }}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </select>
    </label>
  );
}

function diagnosticText(diagnostics?: LabPanelDiagnostics) {
  return diagnostics ? `${diagnostics.strikerPixelHeight}px · feet y=${diagnostics.feetRowPx}` : "—";
}

export function AnimationLabView() {
  const [viewMode, setViewMode] = useState<LabViewMode>("arcade");
  const [settings, setSettings] = useState(INITIAL_STATE);
  const [diagnostics, setDiagnostics] = useState<StageDiagnostics>({});
  const playback = useRef(INITIAL_STATE);
  const handles = useRef<StageHandles>({});
  const scrubber = useRef<HTMLInputElement>(null);
  const readout = useRef<HTMLSpanElement>(null);

  const registerStage = useCallback((option: LabOptionId, handle: LabStageHandle) => {
    const mounted = handles.current;
    mounted[option] = handle;
    return () => {
      if (mounted[option] === handle) delete mounted[option];
      handle.destroy();
    };
  }, []);

  const onDiagnostics = useCallback((value: LabPanelDiagnostics) => {
    setDiagnostics((previous) => {
      const last = previous[value.option];
      if (
        last?.activeFrameLabel === value.activeFrameLabel &&
        Math.round(last.effectivePoseTimeMs) === Math.round(value.effectivePoseTimeMs) &&
        last.usingExternalSpriteSheet === value.usingExternalSpriteSheet &&
        last.strikerPixelHeight === value.strikerPixelHeight &&
        last.feetRowPx === value.feetRowPx &&
        last.activeBlinkSide === value.activeBlinkSide
      ) return previous;

      return { ...previous, [value.option]: value };
    });
  }, []);

  const renderPlayback = useCallback((next: LabPlaybackState) => {
    playback.current = next;
    for (const handle of Object.values(handles.current)) {
      handle.updateState(next);
    }

    // Keep the high-frequency playhead outside the React settings render cycle.
    if (scrubber.current) scrubber.current.value = String(Math.round(next.timeMs));
    if (readout.current) readout.current.textContent = timeLabel(next.timeMs);
  }, []);

  const changePlayback = useCallback((patch: Partial<LabPlaybackState>) => {
    const next = { ...playback.current, ...patch };
    renderPlayback(next);
    setSettings(next);
  }, [renderPlayback]);

  useEffect(() => {
    if (!settings.playing || viewMode === "arcade" || viewMode === "hybrid_production") return;

    let frame = 0;
    let previousTime: number | undefined;

    function tick(now: number) {
      const current = playback.current;
      if (!current.playing) return;

      const elapsed = previousTime === undefined ? 0 : Math.min(now - previousTime, 100);
      previousTime = now;
      const nextTime = current.timeMs + elapsed * current.speed;

      if (nextTime >= current.durationMs && !current.loop) {
        changePlayback({ timeMs: current.durationMs, playing: false });
        return;
      }

      renderPlayback({ ...current, timeMs: nextTime % current.durationMs });
      frame = requestAnimationFrame(tick);
    }

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [changePlayback, renderPlayback, settings.playing, viewMode]);

  const seek = useCallback((timeMs: number) => {
    changePlayback({ timeMs: Math.max(0, Math.min(LAB_DURATION_MS, timeMs)), playing: false });
  }, [changePlayback]);

  const step = useCallback((direction: -1 | 1) => {
    seek(playback.current.timeMs + direction * FRAME_MS);
  }, [seek]);

  const togglePlayback = useCallback(() => {
    const current = playback.current;
    const restart = !current.playing && current.timeMs >= current.durationMs;
    changePlayback({ playing: !current.playing, timeMs: restart ? 0 : current.timeMs });
  }, [changePlayback]);

  useEffect(() => {
    if (viewMode === "arcade" || viewMode === "hybrid_production") return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest("input, select, textarea, [contenteditable]")) return;

      if (event.key === " " || event.code === "Space") {
        if (target?.closest("a, button, [role='button']")) return;
        event.preventDefault();
        if (!event.repeat) togglePlayback();
      } else if (!playback.current.playing && (event.key === "ArrowLeft" || event.key === "ArrowRight")) {
        event.preventDefault();
        step(event.key === "ArrowLeft" ? -1 : 1);
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [step, togglePlayback, viewMode]);

  function selectViewMode(nextMode: LabViewMode) {
    setViewMode(nextMode);
    if (nextMode === "side_by_side" || nextMode === "ab_blink") {
      const blinkOverlay = nextMode === "ab_blink";
      if (playback.current.blinkOverlay !== blinkOverlay) {
        setDiagnostics({});
        changePlayback({ blinkOverlay });
      }
    }
  }

  const markers = settings.action === "curler"
    ? { contact: 550, impact: 1150 }
    : { contact: 800, impact: 1133 };
  const blink = diagnostics.ab_blink;
  const diagnosticA = settings.blinkOverlay
    ? (blink?.activeBlinkSide === "option_a" ? blink : undefined)
    : diagnostics.option_a;
  const diagnosticB = settings.blinkOverlay
    ? (blink?.activeBlinkSide === "option_b" ? blink : undefined)
    : diagnostics.option_b;
  const visibleOptions: LabOptionId[] = settings.blinkOverlay ? ["ab_blink"] : ["option_a", "option_b"];

  return (
    <main className="mx-auto grid max-w-[1344px] gap-3 pt-[max(0.75rem,env(safe-area-inset-top))] pr-[max(0.75rem,env(safe-area-inset-right))] pb-[max(1rem,env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))] md:gap-4">
      <header className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2 border-b border-line pb-3">
        <div className="min-w-0">
          <Link href="/" className="inline-flex min-h-10 items-center text-sm font-semibold text-fg-secondary hover:text-gold">
            ← Back to Match
          </Link>
          <h1 className="font-display text-display-2 text-gold md:text-display-3">ANIMATION LAB</h1>
          <p className="mt-1 text-sm text-fg-secondary">
            {viewMode === "hybrid_production"
              ? "Hybrid Back-View on the real production stage (all 18 clips)"
              : viewMode === "arcade"
              ? "Hybrid Back-View playback"
              : "Option A: 2D Multi-Pose Keyframes + Smear vs Option B: 3D Cel-Shaded → 64-Bit Pixel Grid"}
          </p>
        </div>
        <div role="group" aria-label="View mode" className="flex flex-wrap rounded-control border border-line bg-surface p-0.5">
          <button
            type="button"
            aria-pressed={viewMode === "arcade"}
            onClick={() => selectViewMode("arcade")}
            className="min-h-10 rounded-chip px-3 text-sm font-semibold text-fg-secondary hover:bg-overlay aria-pressed:bg-gold aria-pressed:text-gold-ink"
          >
            Arcade Preview
          </button>
          <button
            type="button"
            aria-pressed={viewMode === "side_by_side"}
            onClick={() => selectViewMode("side_by_side")}
            className="min-h-10 rounded-chip px-3 text-sm font-semibold text-fg-secondary hover:bg-overlay aria-pressed:bg-gold aria-pressed:text-gold-ink"
          >
            Side-by-Side
          </button>
          <button
            type="button"
            aria-pressed={viewMode === "ab_blink"}
            onClick={() => selectViewMode("ab_blink")}
            className="min-h-10 rounded-chip px-3 text-sm font-semibold text-fg-secondary hover:bg-overlay aria-pressed:bg-gold aria-pressed:text-gold-ink"
          >
            A/B Blink
          </button>
          <button
            type="button"
            data-testid="lab-tab-hybrid-production"
            aria-pressed={viewMode === "hybrid_production"}
            onClick={() => selectViewMode("hybrid_production")}
            className="min-h-10 rounded-chip px-3 text-sm font-semibold text-fg-secondary hover:bg-overlay aria-pressed:bg-gold aria-pressed:text-gold-ink"
          >
            Hybrid Production
          </button>
        </div>
      </header>

      <div className={viewMode === "arcade" ? "block" : "hidden"}>
        <ArcadeABView active={viewMode === "arcade"} />
      </div>
      {viewMode === "hybrid_production" && <HybridProductionTab />}
      {(viewMode === "side_by_side" || viewMode === "ab_blink") && (
        <>
          <section
        aria-label="Animation comparison"
        className={settings.blinkOverlay
          ? "mx-auto w-full max-w-[640px]"
          : "mx-auto grid w-full max-w-[640px] gap-3 min-[1280px]:max-w-[1296px] min-[1280px]:grid-cols-2 min-[1280px]:gap-4"}
      >
        {visibleOptions.map((option) => (
          <StagePanel
            key={option}
            option={option}
            cadence={settings.cadence}
            diagnostics={diagnostics[option]}
            playback={playback}
            registerStage={registerStage}
            onDiagnostics={onDiagnostics}
          />
        ))}
      </section>

      <section aria-labelledby="lab-playback" className="notch-panel-frame grid gap-3 p-3 sm:p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 id="lab-playback" className="font-display text-display-1 text-fg">SHARED PLAYBACK</h2>
          <p className="hidden text-xs text-fg-muted md:block">Space to play or pause · ← / → to step while paused</p>
        </div>
        <div className="grid min-w-0 items-center gap-x-4 gap-y-2 lg:grid-cols-[auto_minmax(0,1fr)_auto]">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={togglePlayback}
              aria-keyshortcuts="Space"
              className="min-h-10 min-w-[76px] rounded-control bg-gold px-3 text-sm font-bold text-gold-ink"
            >
              {settings.playing ? "Pause" : "Play"}
            </button>
            <button type="button" aria-label="Step back one frame" className={buttonClass} onClick={() => step(-1)}>Step −1f</button>
            <button type="button" aria-label="Step forward one frame" className={buttonClass} onClick={() => step(1)}>Step +1f</button>
          </div>
          <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3">
            <label htmlFor="lab-timeline" className="text-xs font-semibold tracking-wide text-fg-secondary uppercase">Timeline</label>
            <p className="tabular text-sm font-semibold text-gold">
              <span ref={readout}>0000</span> / {LAB_DURATION_MS} ms
            </p>
            <input
              ref={scrubber}
              id="lab-timeline"
              type="range"
              min={0}
              max={LAB_DURATION_MS}
              step={1}
              defaultValue={0}
              onChange={(event) => seek(event.currentTarget.valueAsNumber)}
              className="col-span-2 h-10 w-full cursor-pointer accent-gold"
            />
            <div className="col-span-2 flex flex-wrap gap-1.5">
              <button type="button" className={buttonClass} onClick={() => seek(markers.contact)}>Contact</button>
              <button type="button" className={buttonClass} onClick={() => seek(markers.impact)}>Impact</button>
            </div>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <LabSelect<LabSpeedMultiplier> label="Speed" value={settings.speed} options={SPEEDS} onChange={(speed) => changePlayback({ speed })} />
            <button
              type="button"
              aria-pressed={settings.loop}
              onClick={() => changePlayback({ loop: !playback.current.loop })}
              className={`${buttonClass} aria-pressed:border-emerald aria-pressed:text-emerald`}
            >
              Loop {settings.loop ? "ON" : "OFF"}
            </button>
          </div>
        </div>
      </section>

      <section aria-label="Comparison controls" className="grid gap-2 border-t border-line pt-3 min-[380px]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
        <div className="min-[380px]:col-span-2 sm:col-span-1">
          <LabSelect<LabActionId> label="Action" value={settings.action} options={ACTIONS} onChange={(action) => changePlayback({ action, timeMs: 0 })} />
        </div>
        <LabSelect<LabSkinId> label="Skin" value={settings.skin} options={SKINS} onChange={(skin) => changePlayback({ skin })} />
        <LabSelect<LabCadenceMode> label="Option B Cadence" value={settings.cadence} options={CADENCES} onChange={(cadence) => changePlayback({ cadence })} />
        <LabSelect label="Camera" value={settings.dollyCamera ? "dolly" : "locked"} options={CAMERAS} onChange={(value) => changePlayback({ dollyCamera: value === "dolly" })} />
        <LabSelect label="Reduced Motion" value={settings.reducedMotion ? "on" : "off"} options={MOTION} onChange={(value) => changePlayback({ reducedMotion: value === "on" })} />
      </section>

      <footer className="tabular flex flex-wrap items-baseline gap-x-4 gap-y-1 border-t border-line py-2 text-xs text-fg-secondary">
        <span className="font-semibold tracking-wide uppercase">Height &amp; feet sync</span>
        <span><strong className="text-gold">A:</strong> {diagnosticText(diagnosticA)}</span>
        <span><strong className="text-focus">B:</strong> {diagnosticText(diagnosticB)}</span>
      </footer>
        </>
      )}
    </main>
  );
}
