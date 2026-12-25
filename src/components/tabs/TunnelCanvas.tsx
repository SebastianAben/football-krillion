"use client";

import { useEffect, useImperativeHandle, useLayoutEffect, useRef, type Ref } from "react";
import type { TunnelView } from "@/engine/tunnel/layout";
import { mountTunnel, type TunnelCue, type TunnelScene } from "@/engine/tunnel/player";

export interface TunnelCanvasHandle {
  /** Jump to the result of a reveal. */
  readonly skip: () => void;
}

export interface TunnelCanvasProps {
  /** A new object plays from the start. */
  readonly scene: TunnelScene;
  readonly winter: boolean;
  readonly reducedMotion: boolean;
  readonly dpr: number;
  /** What covers the picture, measured whenever its box changes. */
  readonly measureInset?: (box: HTMLElement) => TunnelView["inset"];
  readonly onCue?: (cue: TunnelCue) => void;
  readonly onSettled?: () => void;
  readonly ref?: Ref<TunnelCanvasHandle>;
}

/** Decorative: every fact it shows is also in the page's text. Fills its parent. */
export function TunnelCanvas({
  scene, winter, reducedMotion, dpr, measureInset, onCue, onSettled, ref,
}: TunnelCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const tunnelRef = useRef<ReturnType<typeof mountTunnel> | null>(null);
  const shownRef = useRef(scene);
  const latest = useRef({ scene, winter, reducedMotion, dpr, measureInset, onCue, onSettled });
  const syncRef = useRef<() => void>(() => {});

  useLayoutEffect(() => {
    latest.current = { scene, winter, reducedMotion, dpr, measureInset, onCue, onSettled };
  });

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    const box = canvas?.parentElement;
    if (!canvas || !box) return;
    const measure = () => {
      const { winter: snow, reducedMotion: reduced, dpr: ratio, measureInset: inset } = latest.current;
      const rect = box.getBoundingClientRect();
      // Snap to the device pixels the browser snaps the box to, so nothing is resampled.
      const width = Math.max(1, Math.round(rect.right * ratio) - Math.round(rect.left * ratio)) / ratio;
      const height = Math.max(1, Math.round(rect.bottom * ratio) - Math.round(rect.top * ratio)) / ratio;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      return { width, height, dpr: ratio, winter: snow, reduced, inset: inset?.(box) };
    };
    shownRef.current = latest.current.scene;
    let tunnel: ReturnType<typeof mountTunnel>;
    try {
      tunnel = mountTunnel(canvas, shownRef.current, measure(), {
        onCue: (cue) => latest.current.onCue?.(cue),
        onSettled: () => latest.current.onSettled?.(),
      });
    } catch (error) {
      // No canvas: go straight to the text.
      console.warn("Tunnel picture unavailable", error);
      const timer = window.setTimeout(() => latest.current.onSettled?.(), 0);
      return () => window.clearTimeout(timer);
    }
    tunnelRef.current = tunnel;
    syncRef.current = () => tunnel.update(measure());
    const observer = typeof ResizeObserver === "function" ? new ResizeObserver(() => syncRef.current()) : null;
    observer?.observe(box);
    return () => {
      observer?.disconnect();
      syncRef.current = () => {};
      tunnelRef.current = null;
      tunnel.dispose();
    };
  }, []);

  useLayoutEffect(() => {
    syncRef.current();
  }, [winter, reducedMotion, dpr, measureInset]);

  useEffect(() => {
    if (shownRef.current === scene) return;
    shownRef.current = scene;
    syncRef.current();
    tunnelRef.current?.show(scene);
  }, [scene]);

  useImperativeHandle(ref, () => ({ skip: () => tunnelRef.current?.skip() }), []);

  return <canvas ref={canvasRef} aria-hidden="true" data-testid="tunnel-canvas" className="tunnel__canvas" />;
}
