"use client";

/**
 * PB05c S5 "Hybrid Production" lab tab (spec §1.5 "Lab as staging"): mounts the REAL production
 * `StadiumStageController` with every clip forced onto the hybrid director (`hybridClips: "all"`),
 * so the owner reviews exactly the pipeline the game will run (camera presets, variable-horizon
 * pitch, production backdrops, hybrid NPC LOD, faces, numbers, host events), for all 18 clips with
 * the human and bear skins.
 *
 * One WebGL context while the tab is open; it is destroyed when the tab closes. Clips without an
 * authored squad spec play with what exists (camera, ball, keeper, gimmick humans) and are labelled.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { GOAL_ANIMATION_LIST, GOAL_ANIMATIONS, type GoalAnimationId, type ThemeId } from "@/contracts/game";
import { getBackViewTimeline } from "@/engine/stage/backViewTimeline";
import { HYBRID_SCENES } from "@/engine/stage/hybrid/scenes";
import { HYBRID_CLIP_SQUADS } from "@/engine/stage/hybrid/clips";
import { HYBRID_CLIPS } from "@/engine/stage/hybrid/hybridRollout";
import type { ReducedMotionCameraPolicy } from "@/engine/stage/hybrid/types";
import type { HybridStageDebugInfo, StadiumStageController } from "@/engine/stage/stadiumStageController";
import { SYNTHETIC_FIXTURE_SKINS } from "@/repositories/local/syntheticFixtures";

const TICK_MS = 1000 / 60;
const REVIEW_SPEED = 0.35;

const HUMAN_SKIN = SYNTHETIC_FIXTURE_SKINS.find((s) => s.rig.bodyLayer === "body_human_striker")!;
const BEAR_SKIN = SYNTHETIC_FIXTURE_SKINS.find((s) => s.category === "animal_jersey")!;
/** The two club skins are here for their kits (rival kit clash guard); both use the human body for now. */
const IMP_SKIN = SYNTHETIC_FIXTURE_SKINS.find((s) => s.category === "team_entity")!;
const WILDCAT_SKIN = SYNTHETIC_FIXTURE_SKINS.find((s) => s.category === "mascot_player_jersey")!;
const SKINS = { human: HUMAN_SKIN, bear: BEAR_SKIN, imp: IMP_SKIN, wildcat: WILDCAT_SKIN } as const;
const SKIN_LABELS = { human: "Human", bear: "Bear", imp: "Red kit", wildcat: "Striped kit" } as const;
type SkinKey = keyof typeof SKINS;

const AUTHORED = new Set(Object.keys({...HYBRID_CLIP_SQUADS,...HYBRID_SCENES}) as GoalAnimationId[]);

/** Pinned deviations + framing exceptions the spec declares (owner-visible, measured). */
function pinLabel(clip: GoalAnimationId): string {
  if (HYBRID_SCENES[clip]) return " · framing pins approved (see spec §0a)";
  const spec = HYBRID_CLIP_SQUADS[clip];
  const pins = [
    ...(spec?.pinnedDeviations ?? []).map((p) => `${p.constraint} ${p.target}${p.rig ? ` (${p.rig})` : ""}`),
    ...(spec?.framingExceptions ?? []).map((e) => `${e.constraint} ${e.target}`),
  ];
  return pins.length === 0 ? "" : ` · pinned: ${pins.join(", ")}`;
}

interface TabSettings {
  readonly clip: GoalAnimationId;
  readonly skin: SkinKey;
  readonly theme: ThemeId;
  readonly speed: 1 | typeof REVIEW_SPEED;
  readonly loop: boolean;
  readonly reducedMotion: boolean;
  readonly rmPolicy: ReducedMotionCameraPolicy;
  readonly transition: "cut" | "blend";
  readonly debugOverlay: boolean;
  readonly phoneCrop: boolean;
  readonly silhouette: boolean;
  readonly forceCatCameo: boolean;
}

const INITIAL: TabSettings = {
  clip: "outside_box_top_bins_curler",
  skin: "human",
  theme: "matchday",
  speed: 1,
  loop: true,
  reducedMotion: false,
  rmPolicy: "hold_wide",
  transition: "cut",
  debugOverlay: false,
  phoneCrop: false,
  silhouette: false,
  forceCatCameo: false,
};

const buttonClass =
  "min-h-10 rounded-control border border-line-strong bg-raised px-3 text-sm font-semibold text-fg hover:bg-overlay";
const toggleClass = `${buttonClass} aria-pressed:border-gold aria-pressed:text-gold`;

function Toggle({ label, on, onClick, testId }: { label: string; on: boolean; onClick: () => void; testId?: string }) {
  return (
    <button type="button" aria-pressed={on} data-testid={testId} className={toggleClass} onClick={onClick}>
      {label} {on ? "ON" : "OFF"}
    </button>
  );
}

interface Readout {
  readonly elapsedMs: number;
  readonly status: string;
  readonly info: HybridStageDebugInfo | null;
}

export function HybridProductionTab() {
  const hostRef = useRef<HTMLDivElement>(null);
  const controllerRef = useRef<StadiumStageController | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const [settings, setSettings] = useState<TabSettings>(INITIAL);
  const settingsRef = useRef(settings);
  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(paused);
  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);
  const [readout, setReadout] = useState<Readout>({ elapsedMs: 0, status: "booting", info: null });
  /** Last scrub position while paused (the stage holds that frame). */
  const scrubMsRef = useRef(0);

  const timeline = getBackViewTimeline(settings.clip, settings.skin === "bear" ? "bear" : "striker");

  const play = useCallback((controller: StadiumStageController, clip: GoalAnimationId) => {
    controller.dispatch({
      type: "PLAY_ANIMATION",
      animationId: clip,
      outcome: GOAL_ANIMATIONS[clip].outcome,
      pointsAwarded: 0,
      skinBonusPoints: 0,
      cosmeticSeed: 42,
      forceCatCameo: settingsRef.current.forceCatCameo,
    });
  }, []);

  // Boot the real stage once per tab mount; destroy it (and its WebGL context) on unmount.
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let cancelled = false;
    const mountHost = document.createElement("div");
    mountHost.className = "size-full [&_canvas]:block [&_canvas]:size-full [&_canvas]:[image-rendering:pixelated]";
    host.append(mountHost);
    let controller: StadiumStageController | null = null;
    void (async () => {
      const { StadiumStageController: Controller } = await import("@/engine/stage/stadiumStageController");
      if (cancelled) return;
      const initial = settingsRef.current;
      const skin = SKINS[initial.skin];
      controller = new Controller({
        hybridClips: "all",
        hybridDebugOverlay: initial.debugOverlay,
        theme: initial.theme,
        reducedMotion: initial.reducedMotion,
        equippedSkinId: skin.id,
        equippedRig: skin.rig,
        pauseOnHidden: true,
      });
      controllerRef.current = controller;
      controller.setHybridOptions({
        phoneCrop: initial.phoneCrop,
        settings: { reducedMotionPolicy: initial.rmPolicy, transition: initial.transition, silhouette: initial.silhouette },
      });
      controller.setDebugTimeScale(initial.speed);
      const canvas = await controller.init(mountHost);
      if (cancelled) return;
      if (!canvas) {
        setStatus("failed");
        return;
      }
      setStatus("ready");
      play(controller, initial.clip);
    })().catch(() => {
      if (!cancelled) setStatus("failed");
    });
    return () => {
      cancelled = true;
      controllerRef.current = null;
      controller?.destroy();
      mountHost.remove();
    };
  }, [play]);

  // Readout (~10 Hz) + loop: replay when the clip and its epilogue are over.
  useEffect(() => {
    if (status !== "ready") return;
    let frame = 0;
    let last = 0;
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const controller = controllerRef.current;
      if (!controller || now - last < 100) return;
      last = now;
      const playback = controller.getPlayback();
      const phase = controller.getState().phase;
      const s = settingsRef.current;
      if (!pausedRef.current && s.loop && playback.status === "idle" && phase !== "celebrating") {
        play(controller, s.clip);
      }
      setReadout({
        elapsedMs: playback.status === "playing" ? playback.elapsedMs : pausedRef.current ? scrubMsRef.current : 0,
        status: phase === "celebrating" ? "epilogue" : playback.status,
        info: controller.getHybridDebugInfo(),
      });
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [status, play]);

  const update = useCallback((patch: Partial<TabSettings>) => {
    const prev = settingsRef.current;
    const next = { ...prev, ...patch };
    settingsRef.current = next;
    setSettings(next);
    const controller = controllerRef.current;
    if (!controller) return;
    const restart = patch.clip !== undefined || patch.skin !== undefined || patch.theme !== undefined || patch.reducedMotion !== undefined || patch.forceCatCameo !== undefined;
    if (patch.speed !== undefined) controller.setDebugTimeScale(next.speed);
    if (patch.debugOverlay !== undefined || patch.phoneCrop !== undefined) {
      controller.setHybridOptions({ debugOverlay: next.debugOverlay, phoneCrop: next.phoneCrop });
    }
    if (patch.rmPolicy !== undefined || patch.transition !== undefined || patch.silhouette !== undefined) {
      controller.setHybridOptions({
        settings: { reducedMotionPolicy: next.rmPolicy, transition: next.transition, silhouette: next.silhouette },
      });
    }
    if (restart || patch.rmPolicy !== undefined || patch.transition !== undefined || patch.silhouette !== undefined) {
      // SET_SKIN / SET_THEME wait for the clip end: reset first so they apply now.
      controller.dispatch({ type: "RESET_STAGE" });
      if (patch.skin !== undefined) controller.dispatch({ type: "SET_SKIN", skinId: SKINS[next.skin].id, rig: SKINS[next.skin].rig });
      if (patch.theme !== undefined) controller.dispatch({ type: "SET_THEME", theme: next.theme });
      if (patch.reducedMotion !== undefined) controller.dispatch({ type: "SET_REDUCED_MOTION", reducedMotion: next.reducedMotion });
      play(controller, next.clip);
      if (pausedRef.current) controller.debugSeek(scrubMsRef.current);
    }
  }, [play]);

  const seek = useCallback((ms: number) => {
    const controller = controllerRef.current;
    if (!controller) return;
    const s = settingsRef.current;
    const duration = getBackViewTimeline(s.clip, s.skin === "bear" ? "bear" : "striker").durationMs;
    // Hold the last clip tick at most (seeking to durationMs would complete the clip).
    const target = Math.max(0, Math.min(duration - TICK_MS, ms));
    scrubMsRef.current = target;
    pausedRef.current = true;
    setPaused(true);
    controller.dispatch({ type: "SET_PAUSED", paused: true });
    if (controller.getPlayback().status !== "playing") play(controller, s.clip);
    controller.debugSeek(target);
    setReadout((r) => ({ ...r, elapsedMs: target, info: controller.getHybridDebugInfo() }));
  }, [play]);

  const togglePause = useCallback(() => {
    const controller = controllerRef.current;
    if (!controller) return;
    const next = !pausedRef.current;
    pausedRef.current = next;
    setPaused(next);
    controller.dispatch({ type: "SET_PAUSED", paused: next });
    if (!next && controller.getPlayback().status !== "playing") play(controller, settingsRef.current.clip);
  }, [play]);

  const replay = useCallback(() => {
    const controller = controllerRef.current;
    if (!controller) return;
    pausedRef.current = false;
    setPaused(false);
    controller.dispatch({ type: "SET_PAUSED", paused: false });
    controller.dispatch({ type: "RESET_STAGE" });
    play(controller, settingsRef.current.clip);
  }, [play]);

  const info = readout.info;
  const fallback = HYBRID_SCENES[settings.clip] && info?.animationId === settings.clip && !info.squadAuthored;
  const authored = AUTHORED.has(settings.clip);
  const stats = info?.stats ?? null;

  return (
    <section
      aria-labelledby="hybrid-production-title"
      data-testid="hybrid-production-tab"
      className="notch-panel-frame grid min-w-0 gap-3 p-3 sm:p-4"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="hybrid-production-title" className="font-display text-display-1 text-fg">
          HYBRID PRODUCTION
        </h2>
        <p className="text-xs text-fg-muted">
          Real production stage · all 18 clips use hybrid here · {HYBRID_CLIPS.size} live in game
        </p>
      </div>

      <div className="grid min-w-0 grid-cols-1 gap-3 lg:grid-cols-[minmax(0,640px)_minmax(0,1fr)]">
        <div className="grid min-w-0 content-start gap-2">
          <div
            ref={hostRef}
            className="relative aspect-video w-full max-w-[640px] overflow-hidden border border-line bg-surface"
            aria-label="Hybrid production stage"
            data-testid="hybrid-production-stage"
          >
            {status === "loading" ? <p className="absolute inset-0 p-3 text-sm text-fg-muted">Booting stage…</p> : null}
            {status === "failed" ? <p className="absolute inset-0 p-3 text-sm text-coral">Stage failed to start (WebGL).</p> : null}
          </div>
          <p
            data-testid="hybrid-squad-status"
            className={`w-fit rounded-chip border px-2 py-1 text-xs font-semibold ${authored ? "border-emerald text-emerald" : "border-coral text-coral"}`}
          >
            {fallback ? "Scene art unavailable · using standard camera and actors" : authored ? `Squad authored${pinLabel(settings.clip)}` : "Squad not authored yet: camera, ball, keeper and gimmick humans only"}
          </p>
        </div>

        <div className="grid min-w-0 content-start gap-2">
          <label className="grid gap-1 text-xs font-semibold tracking-wide text-fg-secondary uppercase">
            Clip
            <select
              data-testid="hybrid-clip"
              className="min-h-10 w-full min-w-0 rounded-control border border-line-strong bg-raised px-2 text-sm text-fg normal-case"
              value={settings.clip}
              onChange={(e) => update({ clip: e.currentTarget.value as GoalAnimationId })}
            >
              {GOAL_ANIMATION_LIST.map(({ id }, index) => (
                <option key={id} value={id}>
                  #{index + 1} {id}
                  {AUTHORED.has(id) ? "" : " (squad not authored yet)"}
                </option>
              ))}
            </select>
          </label>

          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Skin">
            {(Object.keys(SKINS) as SkinKey[]).map((skin) => (
              <button
                key={skin}
                type="button"
                data-testid={`hybrid-skin-${skin}`}
                aria-pressed={settings.skin === skin}
                className={toggleClass}
                onClick={() => update({ skin })}
              >
                {`${SKIN_LABELS[skin]} #${SKINS[skin].rig.jerseyNumber}`}
              </button>
            ))}
            {(["matchday", "christmas"] as const).map((theme) => (
              <button
                key={theme}
                type="button"
                data-testid={`hybrid-theme-${theme}`}
                aria-pressed={settings.theme === theme}
                className={toggleClass}
                onClick={() => update({ theme })}
              >
                {theme === "christmas" ? "Christmas" : "Matchday"}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              data-testid="hybrid-play"
              className="min-h-10 min-w-[76px] rounded-control bg-gold px-3 text-sm font-bold text-gold-ink"
              onClick={togglePause}
            >
              {paused ? "Play" : "Pause"}
            </button>
            <button type="button" className={buttonClass} onClick={replay} data-testid="hybrid-replay">Replay</button>
            <button type="button" className={buttonClass} onClick={() => seek(scrubMsRef.current - TICK_MS)}>−1 tick</button>
            <button type="button" className={buttonClass} onClick={() => seek((paused ? scrubMsRef.current : readout.elapsedMs) + TICK_MS)}>+1 tick</button>
            {([1, REVIEW_SPEED] as const).map((speed) => (
              <button
                key={speed}
                type="button"
                aria-pressed={settings.speed === speed}
                className={`${buttonClass} aria-pressed:border-emerald aria-pressed:text-emerald`}
                onClick={() => update({ speed })}
              >
                {speed}×
              </button>
            ))}
            <Toggle label="Loop" on={settings.loop} onClick={() => update({ loop: !settings.loop })} />
          </div>

          <input
            data-testid="hybrid-scrubber"
            aria-label="Clip time"
            type="range"
            min={0}
            max={timeline.durationMs}
            step={1}
            value={Math.round(readout.elapsedMs)}
            onChange={(e) => seek(e.currentTarget.valueAsNumber)}
            className="h-10 w-full cursor-pointer accent-gold"
          />
          <div className="flex flex-wrap gap-1.5">
            <button type="button" className={buttonClass} onClick={() => seek(timeline.contactTimeMs)}>Contact {timeline.contactTimeMs}</button>
            <button type="button" className={buttonClass} onClick={() => seek(timeline.impactAtMs)}>Impact {timeline.impactAtMs}</button>
            <button type="button" className={buttonClass} onClick={() => seek(timeline.durationMs)}>Last frame</button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            <Toggle label="Reduced motion" on={settings.reducedMotion} onClick={() => update({ reducedMotion: !settings.reducedMotion })} />
            <button
              type="button"
              className={buttonClass}
              onClick={() => update({ rmPolicy: settings.rmPolicy === "hold_wide" ? "cut" : "hold_wide" })}
            >
              RM camera: {settings.rmPolicy === "hold_wide" ? "hold wide (D6)" : "cut"}
            </button>
            <button
              type="button"
              className={buttonClass}
              onClick={() => update({ transition: settings.transition === "cut" ? "blend" : "cut" })}
            >
              Idle→clip: {settings.transition === "cut" ? "hard cut" : "200 ms blend (Q10)"}
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Toggle label="Debug boxes" testId="hybrid-debug" on={settings.debugOverlay} onClick={() => update({ debugOverlay: !settings.debugOverlay })} />
            <Toggle label="Phone crop" testId="hybrid-phone-crop" on={settings.phoneCrop} onClick={() => update({ phoneCrop: !settings.phoneCrop })} />
            {settings.clip.startsWith("half_field_") && (
              <Toggle label="Force cat" testId="hybrid-force-cat" on={settings.forceCatCameo}
                onClick={() => update({ forceCatCameo: !settings.forceCatCameo })} />
            )}
            <Toggle label="Silhouette" on={settings.silhouette} onClick={() => update({ silhouette: !settings.silhouette })} />
          </div>

          <p data-testid="hybrid-readout" className="tabular text-xs leading-relaxed break-words text-fg-secondary">
            {[
              `${String(Math.round(readout.elapsedMs)).padStart(4, "0")} / ${timeline.durationMs} ms`,
              readout.status,
              info?.active ? `hybrid · camera ${info.cameraLabel ?? "—"}` : "legacy/idle",
              stats ? `humans ${stats.humansDrawn} (culled ${stats.culled})` : "",
              stats ? `NPC keys ${stats.npcTextureKeys}/128 · keeper keys ${stats.keeperTextureKeys}` : "",
              stats ? `textures ${Math.round(stats.textureBytes / 1024)} KB` : "",
              stats && stats.humansDrawn > 0 ? `draw scale ${stats.minDrawScale.toFixed(2)}–${stats.maxDrawScale.toFixed(2)}` : "",
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
      </div>
    </section>
  );
}
