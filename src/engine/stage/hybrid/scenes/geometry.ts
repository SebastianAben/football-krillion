import { projectPitch } from "../../pitchProjection";
import type { HybridCameraState, HybridRigKind } from "../types";
import { pitchPoint, type SceneBody } from "./types";

type Pair = readonly [number, number];
export interface Cell {
  rect: readonly [number, number, number, number];
  bbox: readonly [number, number, number, number];
  head: Pair;
  gr: Pair;
  gl: Pair;
}
export interface KeeperCell extends Cell {
  feet: number;
}
export interface Geometry {
  keeper: { cell: { ax: number; ay: number }; frames: Record<string, Record<string, KeeperCell>> };
  striker: Record<string, Cell>;
  heights: readonly number[];
}
export function placeBody(
  meta: Geometry,
  kind: "keeper" | "striker",
  body: SceneBody,
  camera: HybridCameraState,
  rig: HybridRigKind,
) {
  const p = projectPitch(pitchPoint(body), camera);
  if (!p.visible || p.scale > 95) return null;
  const keeper = kind === "keeper";
  const desired = body.heightPx ?? p.scale * (keeper ? 1.9 : 1.85);
  const buckets = keeper ? Object.keys(meta.keeper.frames[body.frame]!).map(Number) : meta.heights;
  const bucket = buckets.reduce((a, b) =>
    Math.abs(Math.log(desired / b)) < Math.abs(Math.log(desired / a)) ? b : a,
  );
  const key = rig + ":" + bucket + ":" + body.frame;
  const k = keeper ? meta.keeper.frames[body.frame]![bucket]! : null;
  const m = k ?? meta.striker[key]!;
  const scale = keeper ? Math.min(1.1, desired / bucket) : desired / bucket;
  const ax = keeper ? meta.keeper.cell.ax : 88;
  const ay = keeper ? meta.keeper.cell.ay : 150;
  const x = Math.round(p.screenX - ax * scale);
  const y = Math.round(p.screenY - (ay + (k ? k.feet - 1 : 2)) * scale);
  const [l, t, r, b] = m.bbox;
  const box = { left: x + l * scale, top: y + t * scale, right: x + (r + 1) * scale, bottom: y + (b + 1) * scale };
  const probe = ([u, v]: Pair) => ({ x: x + (ax + u) * scale, y: y + (ay + v) * scale });
  return { p, x, y, scale, bucket, m, key, ax, ay, box, head: probe(m.head), hand: probe(m.gr) };
}
