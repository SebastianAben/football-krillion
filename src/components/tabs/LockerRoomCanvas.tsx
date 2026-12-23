"use client";

import {
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useSyncExternalStore,
  type Ref,
} from "react";
import type { ThemeId } from "@/contracts/game";
import type { SkinDefinition } from "@/contracts/skins";
import { shirt } from "@/engine/locker/art";
import { mountLocker } from "@/engine/locker/player";
import { PANEL_QUERY, PANEL_WIDTH, roomCanvasHeight, shirtScale } from "./lockerRoomView";

function subscribeDevicePixelRatio(onChange: () => void): () => void {
  if (typeof window.matchMedia !== "function") return () => {};
  let query: MediaQueryList;
  // The query only matches the current ratio, so it is renewed after every change.
  const watch = () => {
    query = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    query.addEventListener("change", handle);
  };
  const handle = () => {
    query.removeEventListener("change", handle);
    watch();
    onChange();
  };
  watch();
  return () => query.removeEventListener("change", handle);
}

export function useDevicePixelRatio(): number {
  return useSyncExternalStore(
    subscribeDevicePixelRatio,
    () => window.devicePixelRatio || 1,
    () => 1
  );
}

export interface LockerRoomCanvasHandle {
  /** The equipped card was tapped again: he pats his chest. */
  readonly acknowledge: () => void;
}

export interface LockerRoomCanvasProps {
  readonly skins: readonly SkinDefinition[];
  readonly equippedId: string;
  readonly theme: ThemeId;
  readonly reducedMotion: boolean;
  readonly dpr: number;
  readonly ref?: Ref<LockerRoomCanvasHandle>;
}

/** Decorative picture of the room. The cards carry every fact and every control. */
export function LockerRoomCanvas({
  skins,
  equippedId,
  theme,
  reducedMotion,
  dpr,
  ref,
}: LockerRoomCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const roomRef = useRef<ReturnType<typeof mountLocker> | null>(null);
  const shownIdRef = useRef(equippedId);
  const inputsRef = useRef({ equippedId, theme, reducedMotion, dpr });
  const syncRef = useRef<() => void>(() => {});

  useLayoutEffect(() => {
    inputsRef.current = { equippedId, theme, reducedMotion, dpr };
  });

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    const box = canvas?.parentElement;
    if (!canvas || !box) return;

    const measure = () => {
      const { theme: view, reducedMotion: reduced, dpr: ratio } = inputsRef.current;
      const rect = box.getBoundingClientRect();
      // Snap to the device pixels the browser snaps the box to, so nothing is resampled.
      const width = Math.round(rect.right * ratio) - Math.round(rect.left * ratio);
      const boxHeight = Math.round(rect.bottom * ratio) - Math.round(rect.top * ratio);
      const side = window.matchMedia?.(PANEL_QUERY).matches ? PANEL_WIDTH : 0;
      const height = roomCanvasHeight(Math.max(1, width), Math.max(1, boxHeight), ratio, side);
      canvas.style.width = `${width / ratio}px`;
      canvas.style.height = `${height / ratio}px`;
      return { width: width / ratio, height: height / ratio, dpr: ratio, side, theme: view, reduced };
    };

    const id = inputsRef.current.equippedId;
    let room: ReturnType<typeof mountLocker>;
    try {
      room = mountLocker(canvas, skins, id, measure());
    } catch (error) {
      // No canvas support: the cards below still do everything.
      console.warn("Locker Room picture unavailable", error);
      return;
    }
    roomRef.current = room;
    shownIdRef.current = id;
    syncRef.current = () => room.update(measure());

    const observer =
      typeof ResizeObserver === "function"
        ? new ResizeObserver(() => syncRef.current())
        : null;
    observer?.observe(box);

    return () => {
      observer?.disconnect();
      syncRef.current = () => {};
      roomRef.current = null;
      room.dispose();
    };
  }, [skins]);

  useLayoutEffect(() => {
    syncRef.current();
  }, [theme, reducedMotion, dpr]);

  useLayoutEffect(() => {
    if (shownIdRef.current === equippedId) return;
    shownIdRef.current = equippedId;
    roomRef.current?.equip(equippedId);
  }, [equippedId]);

  useImperativeHandle(
    ref,
    () => ({ acknowledge: () => roomRef.current?.equip(shownIdRef.current) }),
    []
  );

  return (
    <div className="locker__view">
      <canvas ref={canvasRef} aria-hidden="true" data-testid="locker-room-canvas" />
    </div>
  );
}

/** The shirt that hangs in the room, drawn at a whole number of device pixels per art pixel. */
export function ShirtThumbnail({
  skin,
  dpr,
}: {
  readonly skin: SkinDefinition;
  readonly dpr: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    let art: HTMLCanvasElement;
    try {
      art = shirt(skin);
    } catch (error) {
      // The card text says the same thing as the picture.
      console.warn("Shirt thumbnail unavailable", error);
      return;
    }
    const scale = shirtScale(dpr);
    canvas.width = art.width * scale;
    canvas.height = art.height * scale;
    canvas.style.width = `${canvas.width / dpr}px`;
    canvas.style.height = `${canvas.height / dpr}px`;
    context.imageSmoothingEnabled = false;
    context.drawImage(art, 0, 0, canvas.width, canvas.height);

    // Whole ratios land on the pixel grid by themselves. At 125% or 150% a card can start between
    // two device pixels, which would double a column, so the shirt is moved onto the grid.
    if (Number.isInteger(dpr)) {
      canvas.style.translate = "none";
      return;
    }
    const snap = () => {
      canvas.style.translate = "none";
      const { left, top } = canvas.getBoundingClientRect();
      const nudge = (edge: number) => (Math.round(edge * dpr) - edge * dpr) / dpr;
      canvas.style.translate = `${nudge(left)}px ${nudge(top)}px`;
    };
    snap();
    window.addEventListener("resize", snap);
    return () => window.removeEventListener("resize", snap);
  }, [skin, dpr]);

  return <canvas ref={canvasRef} aria-hidden="true" className="locker-card__shirt" />;
}
