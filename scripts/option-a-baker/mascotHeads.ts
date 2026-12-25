/**
 * PB06 mascot heads (baker only). A mascot is the ordinary human figure with another head and its
 * own skin colours, so every pose, size and shirt pixel stays the one the clips were tuned on.
 * All measurements are taken with the human head on: see `withPlainHead`.
 */
import * as THREE from "three";
import {
  MAT_ID,
  PALETTE_RAMPS,
  type CharacterRigInstance,
  type MatIdValue,
} from "../../src/prototypes/animation-lab/optionBThreeRig";

export type MascotHead = "imp" | "wildcat";
type Ramp = readonly [string, string, string, string];
type Vec3 = readonly [number, number, number];

/** The bear is not baked in a mascot session, so its three material ids are free for horns, ears and muzzle. */
const MASCOT_RAMPS: Readonly<Record<MascotHead, Partial<Record<MatIdValue, Ramp>>>> = {
  imp: {
    [MAT_ID.SKIN]: ["#6B1238", "#A81F48", "#DB4460", "#F79A94"],
    [MAT_ID.HAIR]: ["#150A18", "#2A1228", "#44203C", "#6A3A58"],
    [MAT_ID.BEAR_MUZZLE]: ["#8C5A34", "#CFA05C", "#F3DC9C", "#FFF4CE"],
  },
  wildcat: {
    [MAT_ID.SKIN]: ["#8A4520", "#C8722C", "#EFA24C", "#FBD290"],
    [MAT_ID.HAIR]: ["#2A1614", "#4C2618", "#6E3A20", "#945228"],
    [MAT_ID.BEAR_MUZZLE]: ["#B48C70", "#E2C8A4", "#F8ECD2", "#FFF9EA"],
    [MAT_ID.BEAR_NOSE_CLAW]: ["#7A2C3C", "#B24C58", "#E07C80", "#F4A8A0"],
  },
};

export const mascotRamps = (head: MascotHead) => ({ ...PALETTE_RAMPS, ...MASCOT_RAMPS[head] });

export interface AttachedMascotHead {
  /** Runs `fn` with the ordinary human head on the same pose. */
  withPlainHead<T>(fn: () => T): T;
}

export function attachMascotHead(
  rig: CharacterRigInstance,
  head: MascotHead,
  materials: Readonly<Record<MatIdValue, THREE.Material>>
): AttachedMascotHead {
  const plain = rig.bones.head.children.filter((c) => c instanceof THREE.Mesh);
  const group = new THREE.Group();
  rig.bones.head.add(group);
  const add = (geom: THREE.BufferGeometry, id: MatIdValue, pos: Vec3, rot: Vec3 = [0, 0, 0], scale: Vec3 = [1, 1, 1]) => {
    rig.disposables.push(geom);
    const m = new THREE.Mesh(geom, materials[id]);
    m.position.set(...pos);
    m.rotation.set(...rot);
    m.scale.set(...scale);
    group.add(m);
  };
  const ball = (r: number) => new THREE.SphereGeometry(r, 20, 16);
  const cone = (r: number, h: number, seg = 12) => new THREE.ConeGeometry(r, h, seg);
  const { SKIN, HAIR, BEAR_MUZZLE: LIGHT, BEAR_NOSE_CLAW: NOSE } = MAT_ID;

  /** Hair running down the middle of the forehead, from `deg[0]` to `deg[1]` above the horizon, `r` wide. */
  const brow = (cy: number, radius: number, deg: readonly [number, number], r: readonly [number, number]) => {
    for (let i = 0; i <= 12; i += 1) {
      const t = i / 12;
      const a = ((deg[0] + (deg[1] - deg[0]) * t) * Math.PI) / 180;
      const w = r[0] + (r[1] - r[0]) * t;
      add(ball(w), HAIR, [0, cy + Math.sin(a) * radius, -Math.cos(a) * radius], [a - Math.PI / 2, 0, 0], [1, Math.min(1, 0.02 / w), 1]);
    }
  };

  // Neck: same place and width as the human one, so the collar line does not move.
  add(new THREE.CylinderGeometry(0.05, 0.05, 0.12, 12), SKIN, [0, 0.02, 0]);

  if (head === "imp") {
    add(ball(0.136), SKIN, [0, 0.145, 0], undefined, [0.98, 1.04, 0.98]);
    // Short slicked-back hair; the sweep ends in a widow's peak on the forehead.
    add(ball(0.141), HAIR, [0, 0.176, 0.034], undefined, [0.96, 0.92, 0.98]);
    brow(0.145, 0.142, [80, 34], [0.075, 0.018]);
    for (const s of [-1, 1] as const) {
      // Horn: one smooth taper that leaves the skull sideways and turns up.
      const from = new THREE.Vector3(s * 0.07, 0.25, 0);
      const horn = new THREE.QuadraticBezierCurve3(
        from, new THREE.Vector3(s * 0.152, 0.285, 0), new THREE.Vector3(s * 0.142, 0.415, -0.01));
      for (let i = 0; i <= 14; i += 1) {
        const p = horn.getPoint(i / 14);
        add(ball(0.046 - 0.033 * (i / 14)), LIGHT, [p.x, p.y, p.z]);
      }
      // Long pointed ear.
      add(cone(0.046, 0.12), SKIN, [s * 0.168, 0.16, 0.01], [0, 0, -s * 1.2], [1, 1, 0.6]);
    }
  } else {
    // The head sits a little higher so the muzzle clears the collar.
    const up = 0.022;
    add(ball(0.146), SKIN, [0, 0.148 + up, 0], undefined, [1.06, 0.96, 1]);
    add(ball(0.066), LIGHT, [0, 0.112 + up, -0.105], undefined, [1.25, 0.9, 1]);
    add(ball(0.021), NOSE, [0, 0.142 + up, -0.168], undefined, [1.3, 0.85, 0.8]);
    for (const s of [-1, 1] as const) {
      // Cheek fur.
      add(cone(0.055, 0.11), SKIN, [s * 0.135, 0.09 + up, 0], [0, 0, -s * 1.95], [1, 1, 0.7]);
      // Tall pointed ear, pink inside, dark tip.
      add(cone(0.074, 0.16, 16), SKIN, [s * 0.1, 0.3 + up, 0.005], [0, 0, -s * 0.24], [1, 1, 0.55]);
      add(cone(0.044, 0.1, 16), NOSE, [s * 0.099, 0.288 + up, -0.022], [0, 0, -s * 0.24], [1, 1, 0.5]);
      add(cone(0.03, 0.065, 12), HAIR, [s * 0.1125, 0.35 + up, 0.005], [0, 0, -s * 0.24], [1.05, 1, 0.62]);
      // Tabby stripes: short bars that come round from each side and leave the spine clear.
      for (const [y, r] of [[0.205, 0.138], [0.15, 0.147], [0.1, 0.138]] as const) {
        const from = s > 0 ? 0.02 : 0.64;
        add(new THREE.TorusGeometry(r, 0.0135, 6, 16, Math.PI * 0.34), HAIR, [0, y + up, 0.004],
          [Math.PI / 2, 0, Math.PI * from], [1.06, 1, 1]);
      }
    }
    // One bar on the crown, so the front of the head is not plain either.
    brow(0.148 + up, 0.139, [84, 44], [0.02, 0.014]);
  }

  const show = (mascot: boolean) => {
    group.visible = mascot;
    for (const m of plain) m.visible = !mascot;
  };
  show(true);
  return {
    withPlainHead(fn) {
      show(false);
      try {
        return fn();
      } finally {
        show(true);
      }
    },
  };
}
