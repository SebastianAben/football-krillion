"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AB_TICK_MS, getClipBeats, quantizeToTickMs } from "./abClock";
import type {
  AbClipId,
  AbControlState,
  AbPanelMetrics,
  AbSkinId,
  AbSpeed,
} from "./abTypes";
import {
  mountHybridBackViewStage,
  type HybridBackViewHandle,
} from "./hybridBackViewController";

const INITIAL_AB_STATE: AbControlState = {
  clip: "ab_curler_wall",
  skin: "human_10",
  timeMs: 0,
  playing: true,
  speed: 1,
  loop: true,
  silhouette: false,
  phoneCrop: false,
  debugOverlay: false,
  reducedMotion: false,
};

const CLIPS: ReadonlyArray<{ readonly value: AbClipId; readonly label: string }> = [
  { value: "ab_curler_wall", label: "Top-Bins Curler (T3 · Free Kick: Wall + Box)" },
  { value: "ab_thunder_linked", label: "30-Yard Thunderbastard (T4 · Open Play)" },
];

const SKINS: ReadonlyArray<{ readonly value: AbSkinId; readonly label: string }> = [
  { value: "human_10", label: "Human #10" },
  { value: "bear_10", label: "Bear #10" },
];

const SPEEDS: ReadonlyArray<{ readonly value: AbSpeed; readonly label: string }> = [
  { value: 1, label: "1×" },
  { value: 0.35, label: "0.35× Slow-Mo" },
];

const btnClass =
  "min-h-9 rounded-control border border-line-strong bg-raised px-2.5 text-xs font-semibold text-fg hover:bg-overlay aria-pressed:border-gold aria-pressed:bg-gold aria-pressed:text-gold-ink";

function MetricsStrip({
  metrics,
  accentClass,
}: {
  readonly metrics: AbPanelMetrics | null;
  readonly accentClass: string;
}) {
  if (!metrics) return null;
  const holdOk = metrics.longestPoseHoldMs <= 250;
  return (
    <div className="flex flex-wrap gap-1.5 border-t border-line bg-canvas/80 px-2.5 py-1.5 font-mono text-[11px] text-fg-secondary">
      <span className={accentClass}>{metrics.activePoseLabel}</span>
      <span>lead:{metrics.leadToContactMs}ms</span>
      <span className={holdOk ? "text-emerald" : "text-danger"}>
        maxHold:{Math.round(metrics.longestPoseHoldMs)}ms
      </span>
      <span>i→celeb:{metrics.impactToCelebrationMs}ms</span>
      <span className={metrics.clearancePassed ? "text-emerald" : "text-danger"}>
        clear:{metrics.tPassClearanceM.toFixed(2)}m
      </span>
      {metrics.parOverflowPx > 0 && (
        <span className="text-gold">PAR:+{metrics.parOverflowPx}px</span>
      )}
    </div>
  );
}

export function ArcadeABView({ active = true }: { readonly active?: boolean }) {
  const [state, setState] = useState<AbControlState>(INITIAL_AB_STATE);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const [error, setError] = useState<string | null>(null);
  const [metrics, setMetrics] = useState<AbPanelMetrics | null>(null);
  const stateRef = useRef<AbControlState>(INITIAL_AB_STATE);
  const stageHost = useRef<HTMLDivElement>(null);
  const stageHandle = useRef<HybridBackViewHandle | null>(null);
  const scrubberRef = useRef<HTMLInputElement>(null);
  const readoutRef = useRef<HTMLSpanElement>(null);

  const beats = getClipBeats(state.clip, state.reducedMotion);

  const renderFrame = useCallback((next: AbControlState) => {
    stateRef.current = next;
    const nextMetrics = stageHandle.current?.render(quantizeToTickMs(next.timeMs), next);

    if (scrubberRef.current) {
      scrubberRef.current.value = String(Math.round(next.timeMs));
    }
    if (readoutRef.current) {
      readoutRef.current.textContent = String(Math.round(next.timeMs)).padStart(4, "0");
    }

    if (nextMetrics) {
      setMetrics((prev) =>
        prev &&
        prev.activePoseLabel === nextMetrics.activePoseLabel &&
        prev.longestPoseHoldMs === nextMetrics.longestPoseHoldMs &&
        prev.tPassClearanceM === nextMetrics.tPassClearanceM
          ? prev
          : nextMetrics
      );
    }
  }, []);

  const updateState = useCallback(
    (patch: Partial<AbControlState>) => {
      const next = { ...stateRef.current, ...patch };
      renderFrame(next);
      setState(next);
    },
    [renderFrame]
  );

  useEffect(() => {
    const el = stageHost.current;
    if (!el) return;
    let activeMount = true;
    const inner = document.createElement("div");
    inner.className = "size-full";
    el.append(inner);

    void mountHybridBackViewStage(inner)
      .then((h) => {
        if (!activeMount) {
          h.destroy();
          return;
        }
        stageHandle.current = h;
        setStatus("ready");
        setError(null);
        const cur = stateRef.current;
        setMetrics(h.render(quantizeToTickMs(cur.timeMs), cur));
      })
      .catch((err: unknown) => {
        if (activeMount) {
          console.error("[ArcadeABView] Stage init failed:", err);
          setError(err instanceof Error ? err.message : String(err));
          setStatus("failed");
        }
      });

    return () => {
      activeMount = false;
      stageHandle.current?.destroy();
      stageHandle.current = null;
      inner.remove();
    };
  }, []);

  // Playback clock
  useEffect(() => {
    if (!state.playing || !active) return;
    let raf = 0;
    let prev: number | undefined;

    const tick = (now: number) => {
      const cur = stateRef.current;
      if (!cur.playing) return;
      const dt = prev === undefined ? 0 : Math.min(now - prev, 80);
      prev = now;
      const curBeats = getClipBeats(cur.clip, cur.reducedMotion);
      const nextTime = cur.timeMs + dt * cur.speed;
      if (nextTime >= curBeats.durationMs && !cur.loop) {
        updateState({ timeMs: curBeats.durationMs, playing: false });
        return;
      }
      renderFrame({ ...cur, timeMs: nextTime % curBeats.durationMs });
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [active, renderFrame, state.playing, updateState]);

  const seek = useCallback(
    (ms: number) => {
      const curBeats = getClipBeats(
        stateRef.current.clip,
        stateRef.current.reducedMotion
      );
      updateState({
        timeMs: Math.max(0, Math.min(curBeats.durationMs, ms)),
        playing: false,
      });
    },
    [updateState]
  );

  const step = useCallback(
    (dir: -1 | 1) => {
      seek(stateRef.current.timeMs + dir * AB_TICK_MS);
    },
    [seek]
  );

  // Keyboard shortcuts (Space = play/pause, Left/Right = ±1 tick)
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const t = e.target instanceof Element ? e.target : null;
      if (t?.closest("input, select, textarea, [contenteditable]")) return;
      if (e.key === " " || e.code === "Space") {
        if (t?.closest("a, button")) return;
        e.preventDefault();
        if (!e.repeat) {
          const cur = stateRef.current;
          const curBeats = getClipBeats(cur.clip, cur.reducedMotion);
          const restart = !cur.playing && cur.timeMs >= curBeats.durationMs;
          updateState({ playing: !cur.playing, timeMs: restart ? 0 : cur.timeMs });
        }
      } else if (!stateRef.current.playing && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
        e.preventDefault();
        step(e.key === "ArrowLeft" ? -1 : 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, step, updateState]);

  const pct = (ms: number) => `${Math.min(100, Math.max(0, (ms / beats.durationMs) * 100)).toFixed(2)}%`;

  return (
    <div className="grid gap-4">
      <article aria-label="Arcade stage" className="mx-auto w-full min-w-0 max-w-[960px] border-t-2 border-focus bg-surface">
        <header className="px-3 py-2">
          <h2 className="text-sm font-bold text-focus">Hybrid Back-View PoC</h2>
          <p className="text-xs text-fg-secondary">
            Back-View lenses: T3 37° · T4 65° wide + push-zoom · 64-bit art with expressive faces
          </p>
        </header>
        <div className="relative aspect-[640/360] w-full overflow-hidden bg-canvas outline -outline-offset-1 outline-line">
          <div ref={stageHost} className="absolute inset-0" />
          {status !== "ready" && (
            <p className="absolute inset-0 grid place-items-center bg-surface p-3 text-center text-xs text-fg-secondary">
              {status === "failed"
                ? `Stage failed to initialize.${error ? ` (${error})` : ""}`
                : "Loading Hybrid Back-View PoC…"}
            </p>
          )}
        </div>
        <MetricsStrip metrics={metrics} accentClass="text-focus font-semibold" />
      </article>

      <section className="notch-panel-frame grid gap-3 p-3 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => updateState({ playing: !state.playing })}
              className="min-h-9 min-w-[72px] rounded-control bg-gold px-3 text-xs font-bold text-gold-ink"
            >
              {state.playing ? "Pause" : "Play"}
            </button>
            <button type="button" className={btnClass} onClick={() => step(-1)}>
              −1 tick
            </button>
            <button type="button" className={btnClass} onClick={() => step(1)}>
              +1 tick
            </button>
            <button
              type="button"
              className={btnClass}
              onClick={() => seek(beats.leadB)}
            >
              Contact ({beats.leadB}ms)
            </button>
            <button
              type="button"
              className={btnClass}
              onClick={() => seek(beats.impactMs)}
            >
              Impact
            </button>
          </div>
          <div className="font-mono text-xs text-gold">
            <span ref={readoutRef}>0000</span> / {beats.durationMs} ms
          </div>
        </div>

        {/* Scrubber with contact and impact markers */}
        <div className="relative pt-2">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-2">
            <span
              title="Contact"
              style={{ left: pct(beats.leadB) }}
              className="absolute top-0 h-2.5 w-1 -translate-x-1/2 bg-gold"
            />
            <span
              title="Impact"
              style={{ left: pct(beats.impactMs) }}
              className="absolute top-0 h-2.5 w-1 -translate-x-1/2 bg-[#FF7A2F]"
            />
          </div>
          <input
            ref={scrubberRef}
            type="range"
            aria-label="Arcade playback timeline"
            min={0}
            max={beats.durationMs}
            step={1}
            defaultValue={0}
            onChange={(e) => seek(e.currentTarget.valueAsNumber)}
            className="h-8 w-full cursor-pointer accent-gold"
          />
        </div>

        {/* Clip, Skin, Speed & Toggle controls */}
        <div className="flex flex-wrap items-center gap-2 border-t border-line pt-2.5">
          <select
            aria-label="Clip"
            value={state.clip}
            onChange={(e) =>
              updateState({ clip: e.target.value as AbClipId, timeMs: 0 })
            }
            className="min-h-9 max-w-full rounded-control border border-line-strong bg-raised px-2 text-xs font-semibold text-fg"
          >
            {CLIPS.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>

          <div role="group" aria-label="Skin" className="flex gap-1">
            {SKINS.map((s) => (
              <button
                key={s.value}
                type="button"
                aria-pressed={state.skin === s.value}
                onClick={() => updateState({ skin: s.value })}
                className={btnClass}
              >
                {s.label}
              </button>
            ))}
          </div>

          <div role="group" aria-label="Speed" className="flex gap-1">
            {SPEEDS.map((sp) => (
              <button
                key={sp.value}
                type="button"
                aria-pressed={state.speed === sp.value}
                onClick={() => updateState({ speed: sp.value })}
                className={btnClass}
              >
                {sp.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            aria-pressed={state.loop}
            onClick={() => updateState({ loop: !state.loop })}
            className={btnClass}
          >
            Loop {state.loop ? "ON" : "OFF"}
          </button>
          <button
            type="button"
            aria-pressed={state.silhouette}
            onClick={() => updateState({ silhouette: !state.silhouette })}
            className={btnClass}
          >
            Silhouette
          </button>
          <button
            type="button"
            aria-pressed={state.phoneCrop}
            onClick={() => updateState({ phoneCrop: !state.phoneCrop })}
            className={btnClass}
          >
            Phone Crop (PAR)
          </button>
          <button
            type="button"
            aria-pressed={state.debugOverlay}
            onClick={() => updateState({ debugOverlay: !state.debugOverlay })}
            className={btnClass}
          >
            Debug Overlay
          </button>
          <button
            type="button"
            aria-pressed={state.reducedMotion}
            onClick={() => updateState({ reducedMotion: !state.reducedMotion })}
            className={btnClass}
          >
            Reduced Motion
          </button>
        </div>
      </section>
    </div>
  );
}
