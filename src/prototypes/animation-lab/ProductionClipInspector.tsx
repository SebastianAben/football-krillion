"use client";

/**
 * Production clip inspector (revision spec §E.5 / §F9): scrubs the real Option A atlas through
 * the real back-view timeline for all 18 clips, human or bear, with the keeper phase model.
 * PixiJS only — it renders the shipped sheets exactly as the stage does (no three.js).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Application, Container, Graphics, Sprite, Texture } from "pixi.js";
import { GOAL_ANIMATION_LIST, type GoalAnimationId } from "@/contracts/game";
import type { ModularSpriteRigSpec } from "@/contracts/skins";
import {
  getBackViewTimeline,
  sampleBackViewAnimation,
  type StrikerRigKind,
} from "@/engine/stage/backViewTimeline";
import { OPTION_A_CLIP_BEATS } from "@/engine/stage/optionABeats";
import {
  OPTION_A_ASSET_PATHS,
  OptionAStrikerTextureCache,
  buildOptionAKeeperAtlasTextures,
  loadOptionAAtlasSources,
  selectOptionAFrame,
  selectOptionAKeeperFrame,
  solveOptionAAirborneContactLifts,
  type LoadedOptionAAtlasSources,
  type OptionAKeeperAtlasTextures,
  OPTION_A_KEEPER_FRAME_IDS,
  OPTION_A_STRIKER_FRAME_IDS,
  getOptionAStrikerFrameClass,
  getOptionAKeeperFrameClass,
} from "@/engine/stage/optionAAtlas";
import { GOAL_HALF_WIDTH_M, GOAL_HEIGHT_M, projectPitch, type BackViewCamera } from "@/engine/stage/pitchProjection";

const TICK_MS = 1000 / 60;
const W = 640;
const H = 360;

const HUMAN_RIG: ModularSpriteRigSpec = {
  rigVersion: "1.0",
  frameWidth: 64,
  frameHeight: 128,
  bodyLayer: "body_human_striker",
  headMascotLayer: "head_human_playmaker",
  jerseyLayer: "jersey_solid",
  jerseyPrimaryHex: "#E84C3D",
  jerseySecondaryHex: "#FFFFFF",
  jerseyNumber: 10,
  fxLayer: null,
};
const BEAR_RIG: ModularSpriteRigSpec = {
  ...HUMAN_RIG,
  bodyLayer: "body_animal_stout",
  headMascotLayer: "bear_grizzly",
  jerseyNumber: 9,
};

interface InspectorState {
  readonly clip: GoalAnimationId;
  readonly rig: StrikerRigKind;
  readonly reducedMotion: boolean;
  readonly timeMs: number;
  readonly playing: boolean;
  readonly speed: 0.25 | 0.5 | 1;
}

const controlClass =
  "min-h-10 rounded-control border border-line-strong bg-raised px-3 text-sm font-semibold text-fg hover:bg-overlay";

function drawPitch(g: Graphics, cam: BackViewCamera): void {
  g.clear();
  g.rect(0, 0, W, cam.horizonY).fill(0x14202e);
  g.rect(0, cam.horizonY, W, H - cam.horizonY).fill(0x2f6b3a);
  const line = (ax: number, az: number, bx: number, bz: number, ay = 0, by = 0) => {
    const a = projectPitch({ xM: ax, yM: ay, zM: az }, cam);
    const b = projectPitch({ xM: bx, yM: by, zM: bz }, cam);
    if (!a.visible || !b.visible) return;
    g.moveTo(Math.round(a.screenX), Math.round(a.screenY)).lineTo(Math.round(b.screenX), Math.round(b.screenY));
  };
  line(-30, 0, 30, 0);
  line(-9.16, 5.5, 9.16, 5.5);
  line(-9.16, 0, -9.16, 5.5);
  line(9.16, 0, 9.16, 5.5);
  line(-20.16, 16.5, 20.16, 16.5);
  line(-20.16, 0, -20.16, 16.5);
  line(20.16, 0, 20.16, 16.5);
  g.stroke({ width: 1, color: 0xdfe9df, alpha: 0.85 });
  line(-GOAL_HALF_WIDTH_M, 0, -GOAL_HALF_WIDTH_M, 0, 0, GOAL_HEIGHT_M);
  line(GOAL_HALF_WIDTH_M, 0, GOAL_HALF_WIDTH_M, 0, 0, GOAL_HEIGHT_M);
  line(-GOAL_HALF_WIDTH_M, 0, GOAL_HALF_WIDTH_M, 0, GOAL_HEIGHT_M, GOAL_HEIGHT_M);
  g.stroke({ width: 2, color: 0xffffff });
}

export function ProductionClipInspector() {
  const hostRef = useRef<HTMLDivElement>(null);
  const appRef = useRef<{
    app: Application;
    pitch: Graphics;
    keeper: Sprite;
    striker: Sprite;
    ball: Graphics;
    sources: LoadedOptionAAtlasSources;
    strikerCache: OptionAStrikerTextureCache;
    keeperAtlas: OptionAKeeperAtlasTextures;
  } | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const [state, setState] = useState<InspectorState>({
    clip: "tap_in_goal_line_walk_in",
    rig: "striker",
    reducedMotion: false,
    timeMs: 0,
    playing: false,
    speed: 0.5,
  });
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);
  const [readout, setReadout] = useState("");

  const timeline = useMemo(() => getBackViewTimeline(state.clip, state.rig), [state.clip, state.rig]);

  const render = useCallback(() => {
    const ctx = appRef.current;
    if (!ctx) return;
    const s = stateRef.current;
    const sample = sampleBackViewAnimation(s.clip, s.timeMs, s.reducedMotion, s.rig);
    const cam = sample.camera;
    drawPitch(ctx.pitch, cam);

    const lifts = solveOptionAAirborneContactLifts(ctx.sources.manifest, s.rig);
    const sel = selectOptionAFrame(s.clip, s.timeMs, {
      rigKind: s.rig,
      reducedMotion: s.reducedMotion,
      headerContactLiftM: lifts.headerContactLiftM,
      bicycleContactLiftM: lifts.bicycleContactLiftM,
    });
    const texSet = ctx.strikerCache.getOrBuild(s.rig === "bear" ? BEAR_RIG : HUMAN_RIG, sel.mirror);
    ctx.striker.visible = sample.striker.visible;
    ctx.striker.texture = texSet.frames[sel.frameId];
    ctx.striker.anchor.set(texSet.ax / texSet.cell, texSet.ay / texSet.cell);
    ctx.striker.position.set(
      Math.round(sample.striker.projected.screenX),
      Math.round(sample.striker.projected.screenY - sel.liftPx)
    );

    const bucket = sample.keeper.sizeBucket;
    const kb = ctx.keeperAtlas.byBucket[bucket];
    const { frameId: keeperFrame, bobY } = selectOptionAKeeperFrame(sample.keeper, bucket);
    ctx.keeper.visible = sample.keeper.projected.visible;
    ctx.keeper.texture = kb.frames[keeperFrame] ?? Texture.EMPTY;
    ctx.keeper.anchor.set(kb.meta.ax / kb.meta.cellW, kb.meta.ay / kb.meta.cellH);
    ctx.keeper.position.set(
      Math.round(sample.keeper.projected.screenX),
      Math.round(sample.keeper.projected.screenY + bobY)
    );

    ctx.ball.clear();
    if (sample.ball.visible) {
      const r = sample.ball.sizePx / 2;
      ctx.ball
        .circle(Math.round(sample.ball.projected.screenX), Math.round(sample.ball.projected.screenY), r)
        .fill(0xf4f2e8)
        .stroke({ width: 1, color: 0x0e1528 });
    }
    // Pitch z grows toward the camera: the ball only draws over the striker when it is nearer the camera.
    const ballBehindStriker = sample.ball.position.zM <= sample.striker.position.zM;
    ctx.app.stage.setChildIndex(ctx.ball, ballBehindStriker ? 2 : 3);

    const beat = OPTION_A_CLIP_BEATS[s.clip].beats.find((b) => s.timeMs >= b.startMs && s.timeMs < b.endMs);
    const touch = timeline.touchesMs.find((t) => Math.abs(s.timeMs - t) < TICK_MS);
    const marks = [
      touch !== undefined ? `TOUCH@${touch}` : "",
      Math.abs(s.timeMs - timeline.contactTimeMs) < TICK_MS ? "CONTACT" : "",
      Math.abs(s.timeMs - timeline.impactAtMs) < TICK_MS ? "IMPACT" : "",
    ].filter(Boolean);
    setReadout(
      [
        `${Math.round(s.timeMs).toString().padStart(4, "0")} ms`,
        `striker ${sel.frameId} [${getOptionAStrikerFrameClass(sel.rawFrameId)}${beat ? ` ${beat.moveM} m` : ""}]${sel.mirror ? " mirrored" : ""}`,
        `pos (${sample.striker.position.xM.toFixed(2)}, ${sample.striker.position.zM.toFixed(2)})`,
        `keeper ${keeperFrame} [${getOptionAKeeperFrameClass(keeperFrame)}] b${bucket} y=${sample.keeper.position.yM.toFixed(2)}`,
        `ball ${sample.ball.sizePx}px`,
        marks.join(" "),
      ].join(" · ")
    );
  }, [timeline]);

  // Boot PixiJS once.
  useEffect(() => {
    let cancelled = false;
    let created: Application | null = null;
    (async () => {
      const sources = await loadOptionAAtlasSources();
      if (!sources || cancelled) {
        if (!cancelled) setStatus("failed");
        return;
      }
      const app = new Application();
      await app.init({ width: W, height: H, background: 0x0b1220, antialias: false, resolution: 1 });
      if (cancelled) {
        app.destroy(true, { children: true });
        return;
      }
      created = app;
      app.canvas.style.width = "100%";
      app.canvas.style.height = "auto";
      app.canvas.style.imageRendering = "pixelated";
      hostRef.current?.appendChild(app.canvas);
      const pitch = new Graphics();
      const keeper = new Sprite();
      const ball = new Graphics();
      const striker = new Sprite();
      const layer = new Container();
      app.stage.addChild(pitch, keeper, ball, striker, layer);
      appRef.current = {
        app,
        pitch,
        keeper,
        striker,
        ball,
        sources,
        strikerCache: new OptionAStrikerTextureCache(sources),
        keeperAtlas: buildOptionAKeeperAtlasTextures(sources),
      };
      app.ticker.add((ticker) => {
        const s = stateRef.current;
        if (!s.playing) return;
        const dur = getBackViewTimeline(s.clip, s.rig).durationMs;
        const next = s.timeMs + Math.min(50, ticker.deltaMS) * s.speed;
        setState((prev) => ({ ...prev, timeMs: next >= dur ? 0 : next }));
      });
      setStatus("ready");
    })().catch(() => {
      if (!cancelled) setStatus("failed");
    });
    return () => {
      cancelled = true;
      const ctx = appRef.current;
      appRef.current = null;
      ctx?.strikerCache.destroy();
      ctx?.keeperAtlas.destroy();
      created?.destroy(true, { children: true });
    };
  }, []);

  useEffect(() => {
    if (status === "ready") render();
  }, [state, status, render]);

  const step = (ticks: number) =>
    setState((s) => ({
      ...s,
      playing: false,
      timeMs: Math.max(0, Math.min(timeline.durationMs, Math.round((s.timeMs + ticks * TICK_MS) / TICK_MS) * TICK_MS)),
    }));

  return (
    <section
      aria-labelledby="production-inspector"
      data-testid="production-clip-inspector"
      className="notch-panel-frame mx-auto grid w-full max-w-[1344px] gap-3 p-3 sm:p-4"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="production-inspector" className="font-display text-display-1 text-fg">
          PRODUCTION CLIPS (OPTION A ATLAS)
        </h2>
        <p className="text-xs text-fg-muted">
          All 18 clips · real baked frames · revision spec run-ups and keeper phases
        </p>
      </div>
      <div className="grid gap-3 lg:grid-cols-[minmax(0,640px)_minmax(0,1fr)]">
        <div ref={hostRef} className="w-full max-w-[640px] border border-line bg-surface" aria-label="Production clip stage">
          {status === "loading" ? <p className="p-3 text-sm text-fg-muted">Loading atlas…</p> : null}
          {status === "failed" ? <p className="p-3 text-sm text-coral">Atlas failed to load.</p> : null}
        </div>
        <div className="grid content-start gap-2">
          <label className="grid gap-1 text-xs font-semibold tracking-wide text-fg-secondary uppercase">
            Clip
            <select
              data-testid="inspector-clip"
              className="min-h-10 rounded-control border border-line-strong bg-raised px-2 text-sm text-fg"
              value={state.clip}
              onChange={(e) => {
                const clip = e.currentTarget.value as GoalAnimationId;
                setState((s) => ({ ...s, clip, timeMs: 0 }));
              }}
            >
              {GOAL_ANIMATION_LIST.map(({ id }) => (
                <option key={id} value={id}>
                  {id} · {OPTION_A_CLIP_BEATS[id].vocab}
                </option>
              ))}
            </select>
          </label>
          <div className="flex flex-wrap gap-1.5">
            {(["striker", "bear"] as const).map((rig) => (
              <button
                key={rig}
                type="button"
                aria-pressed={state.rig === rig}
                className={`${controlClass} aria-pressed:border-gold aria-pressed:text-gold`}
                onClick={() => setState((s) => ({ ...s, rig }))}
              >
                {rig === "bear" ? "Bear #9" : "Human #10"}
              </button>
            ))}
            <button
              type="button"
              aria-pressed={state.reducedMotion}
              className={`${controlClass} aria-pressed:border-gold aria-pressed:text-gold`}
              onClick={() => setState((s) => ({ ...s, reducedMotion: !s.reducedMotion }))}
            >
              Reduced motion {state.reducedMotion ? "ON" : "OFF"}
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              data-testid="inspector-play"
              className="min-h-10 min-w-[76px] rounded-control bg-gold px-3 text-sm font-bold text-gold-ink"
              onClick={() => setState((s) => ({ ...s, playing: !s.playing }))}
            >
              {state.playing ? "Pause" : "Play"}
            </button>
            <button type="button" data-testid="inspector-step-back" className={controlClass} onClick={() => step(-1)}>
              −1 tick
            </button>
            <button type="button" data-testid="inspector-step" className={controlClass} onClick={() => step(1)}>
              +1 tick
            </button>
            <button type="button" className={controlClass} onClick={() => step(6)}>
              +6 ticks
            </button>
            {([0.25, 0.5, 1] as const).map((speed) => (
              <button
                key={speed}
                type="button"
                aria-pressed={state.speed === speed}
                className={`${controlClass} aria-pressed:border-emerald aria-pressed:text-emerald`}
                onClick={() => setState((s) => ({ ...s, speed }))}
              >
                {speed}×
              </button>
            ))}
          </div>
          <input
            data-testid="inspector-scrubber"
            aria-label="Clip time"
            type="range"
            min={0}
            max={timeline.durationMs}
            step={1}
            value={Math.round(state.timeMs)}
            onChange={(e) => {
              const timeMs = e.currentTarget.valueAsNumber;
              setState((s) => ({ ...s, playing: false, timeMs }));
            }}
            className="h-10 w-full cursor-pointer accent-gold"
          />
          <div className="flex flex-wrap gap-1.5">
            {timeline.touchesMs.map((t) => (
              <button key={t} type="button" className={controlClass} onClick={() => setState((s) => ({ ...s, playing: false, timeMs: t }))}>
                Touch {t}
              </button>
            ))}
            <button type="button" className={controlClass} onClick={() => setState((s) => ({ ...s, playing: false, timeMs: timeline.contactTimeMs }))}>
              Contact {timeline.contactTimeMs}
            </button>
            <button type="button" className={controlClass} onClick={() => setState((s) => ({ ...s, playing: false, timeMs: timeline.impactAtMs }))}>
              Impact {timeline.impactAtMs}
            </button>
          </div>
          <p data-testid="inspector-readout" className="tabular text-xs leading-relaxed break-words text-fg-secondary">
            {readout}
          </p>
        </div>
      </div>
      <FrameGallery />
    </section>
  );
}

/** Every baked frame, labelled with its class (§E.5): striker, bear and keeper bucket 96. */
function FrameGallery() {
  const [body, setBody] = useState<"striker" | "bear" | "keeper">("striker");
  const [manifest, setManifest] = useState<LoadedOptionAAtlasSources["manifest"] | null>(null);
  useEffect(() => {
    let cancelled = false;
    fetch(OPTION_A_ASSET_PATHS.manifest)
      .then((r) => r.json())
      .then((m: LoadedOptionAAtlasSources["manifest"]) => {
        if (!cancelled) setManifest(m);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);
  if (!manifest) return null;
  const cells =
    body === "keeper"
      ? OPTION_A_KEEPER_FRAME_IDS.map((id) => {
          const b = manifest.keeper.buckets["96"]!;
          const [x, y, w, h] = b.rects[id]!;
          return { id, cls: getOptionAKeeperFrameClass(id), x, y, w, h };
        })
      : OPTION_A_STRIKER_FRAME_IDS.map((id) => {
          const [x, y] = manifest[body].frames[id].rect;
          return { id, cls: getOptionAStrikerFrameClass(id), x: x + 30, y: y + 18, w: 116, h: 154 };
        });
  const image = body === "keeper" ? OPTION_A_ASSET_PATHS.keeper : body === "bear" ? OPTION_A_ASSET_PATHS.bear : OPTION_A_ASSET_PATHS.striker;
  return (
    <details className="border-t border-line pt-2">
      <summary className="cursor-pointer text-sm font-semibold text-fg-secondary">
        Frame gallery ({OPTION_A_STRIKER_FRAME_IDS.length} striker / bear, {OPTION_A_KEEPER_FRAME_IDS.length} keeper)
      </summary>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {(["striker", "bear", "keeper"] as const).map((b) => (
          <button
            key={b}
            type="button"
            aria-pressed={body === b}
            className={`${controlClass} aria-pressed:border-gold aria-pressed:text-gold`}
            onClick={() => setBody(b)}
          >
            {b}
          </button>
        ))}
      </div>
      <ul className="mt-2 flex flex-wrap gap-2">
        {cells.map((c) => (
          <li key={c.id} className="grid gap-0.5 text-[10px] text-fg-muted">
            <span
              role="img"
              aria-label={c.id}
              style={{
                width: c.w,
                height: c.h,
                backgroundImage: `url(${image})`,
                backgroundPosition: `-${c.x}px -${c.y}px`,
                imageRendering: "pixelated",
              }}
              className="block bg-[#1d3a26]"
            />
            <span>
              {c.id} · {c.cls}
            </span>
          </li>
        ))}
      </ul>
    </details>
  );
}
