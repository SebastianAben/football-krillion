/**
 * Heads of the skins (baker only, PB06 and PB07). A skin is the ordinary human figure with another
 * head and its own skin colours, so every pose, size and shirt pixel stays the one the clips were
 * tuned on. Animals may also swap hands for flippers or claws and carry a tail (owner 2026-12-25).
 * All measurements are taken with the plain human on: see `withPlainHead`.
 */
import * as THREE from "three";
import {
  MAT_ID,
  PALETTE_RAMPS,
  type CharacterRigInstance,
  type MatIdValue,
} from "../../src/prototypes/animation-lab/optionBThreeRig";
import type { LabBoneName } from "../../src/prototypes/animation-lab/labChoreography";

export type MascotHead = "imp" | "wildcat" | "sky_seven" | "penguin" | "samba_star" | "cool_blue" | "gorilla" | "dino_blast"
  | "blue_lion" | "royal_guard" | "boxer_imp" | "red_heron";
type Ramp = readonly [string, string, string, string];
type Vec3 = readonly [number, number, number];

/** The bear is not baked in a mascot session, so its three material ids are free for horns, ears and muzzle. */
const MASCOT_RAMPS: Readonly<Record<MascotHead, Partial<Record<MatIdValue, Ramp>>>> = {
  imp: {
    [MAT_ID.SKIN]: ["#6B1238", "#A81F48", "#DB4460", "#F79A94"],
    [MAT_ID.HAIR]: ["#150A18", "#2A1228", "#44203C", "#6A3A58"],
    [MAT_ID.BEAR_MUZZLE]: ["#8C5A34", "#CFA05C", "#F3DC9C", "#FFF4CE"],
    // The trident of his celebration.
    [MAT_ID.BEAR_NOSE_CLAW]: ["#94641A", "#D09A2C", "#F4CC50", "#FFF2B0"],
  },
  wildcat: {
    [MAT_ID.SKIN]: ["#8A4520", "#C8722C", "#EFA24C", "#FBD290"],
    [MAT_ID.HAIR]: ["#2A1614", "#4C2618", "#6E3A20", "#945228"],
    [MAT_ID.BEAR_MUZZLE]: ["#B48C70", "#E2C8A4", "#F8ECD2", "#FFF9EA"],
    [MAT_ID.BEAR_NOSE_CLAW]: ["#7A2C3C", "#B24C58", "#E07C80", "#F4A8A0"],
  },
  sky_seven: {
    [MAT_ID.SKIN]: ["#7C4232", "#B4714C", "#DDA878", "#F2D2A8"],
    [MAT_ID.HAIR]: ["#0C0A10", "#191520", "#2C2530", "#544A58"],
    // Clipped sides.
    [MAT_ID.BEAR_MUZZLE]: ["#33241F", "#553A2E", "#7A5440", "#9C7054"],
  },
  penguin: {
    [MAT_ID.SKIN]: ["#14161F", "#272C3A", "#40485C", "#6E7A92"],
    // Neck patches.
    [MAT_ID.HAIR]: ["#A86414", "#DE9A1E", "#F8C83C", "#FFE68A"],
    [MAT_ID.BEAR_MUZZLE]: ["#A8B0C4", "#DCE2EA", "#F6F8F8", "#FFFFFF"],
    [MAT_ID.BEAR_NOSE_CLAW]: ["#9C4210", "#DC6E14", "#FA9A2C", "#FFC868"],
    // Webbed feet.
    [MAT_ID.BOOTS_DARK]: ["#8A3A10", "#C86014", "#F28C28", "#FFB858"],
  },
  samba_star: {
    [MAT_ID.SKIN]: ["#5E3022", "#935236", "#BE7C52", "#E0AC7E"],
    [MAT_ID.HAIR]: ["#100A0C", "#22151A", "#3C2628", "#64463C"],
    // Headband.
    [MAT_ID.BEAR_MUZZLE]: ["#8E9AA8", "#D2DAE0", "#F4F6F4", "#FFFFFF"],
  },
  cool_blue: {
    [MAT_ID.SKIN]: ["#A06450", "#D49878", "#F0C4A0", "#FFE6CC"],
    [MAT_ID.HAIR]: ["#3A2616", "#644424", "#90683A", "#C09A5C"],
    // Clipped sides.
    [MAT_ID.BEAR_MUZZLE]: ["#6A4A38", "#94694C", "#B88C68", "#D8B08C"],
  },
  gorilla: {
    [MAT_ID.SKIN]: ["#1B1A24", "#34323F", "#524F5E", "#7E7A8A"],
    // Long blond hair, tied back.
    [MAT_ID.HAIR]: ["#8A6420", "#C89A34", "#F0CC5C", "#FFEEA4"],
    [MAT_ID.BEAR_MUZZLE]: ["#5C4A4E", "#8E767A", "#B89EA0", "#DCC6C4"],
    [MAT_ID.BEAR_NOSE_CLAW]: ["#14121A", "#201C26", "#322C38", "#4C4452"],
  },
  dino_blast: {
    [MAT_ID.SKIN]: ["#3C2470", "#6440A8", "#8E66D6", "#BE9CF4"],
    // Back plates.
    [MAT_ID.HAIR]: ["#A05A10", "#E08C1C", "#FFBC3C", "#FFE48C"],
    [MAT_ID.BEAR_MUZZLE]: ["#8C74B8", "#BCA6E0", "#DECEF6", "#F4ECFF"],
    [MAT_ID.BEAR_NOSE_CLAW]: ["#24143E", "#38205C", "#54347E", "#7450A0"],
  },
  blue_lion: {
    [MAT_ID.SKIN]: ["#8A5A1E", "#C68E34", "#EDC060", "#FFE6A4"],
    // Mane.
    [MAT_ID.HAIR]: ["#141C52", "#22388C", "#3A62CC", "#7CA6F4"],
    [MAT_ID.BEAR_MUZZLE]: ["#B09070", "#E0CCA8", "#F8EED8", "#FFFBF0"],
    [MAT_ID.BEAR_NOSE_CLAW]: ["#2A1A1C", "#4A2C2C", "#704440", "#94625A"],
  },
  royal_guard: {
    [MAT_ID.SKIN]: ["#8A4E38", "#C07E58", "#E6B488", "#FBDCB8"],
    // Helmet.
    [MAT_ID.BEAR_MUZZLE]: ["#3E4658", "#6C788E", "#A4B2C4", "#E2EAF2"],
    // Crown.
    [MAT_ID.HAIR]: ["#8A5A10", "#D0921C", "#F8CC40", "#FFF0A0"],
    // Jewels.
    [MAT_ID.BEAR_NOSE_CLAW]: ["#5C1030", "#98183C", "#D42C50", "#F8748C"],
  },
  boxer_imp: {
    [MAT_ID.SKIN]: ["#6B1238", "#A81F48", "#DB4460", "#F79A94"],
    [MAT_ID.HAIR]: ["#150A18", "#2A1228", "#44203C", "#6A3A58"],
    [MAT_ID.BEAR_MUZZLE]: ["#8C5A34", "#CFA05C", "#F3DC9C", "#FFF4CE"],
    // Headguard and gloves.
    [MAT_ID.BEAR_NOSE_CLAW]: ["#123A6E", "#1C64B0", "#3498E4", "#90D4FC"],
  },
  red_heron: {
    // White plumage.
    [MAT_ID.SKIN]: ["#8C8494", "#C4C0CA", "#ECEAEC", "#FFFFFF"],
    // Dark curls.
    [MAT_ID.HAIR]: ["#120C10", "#241A1C", "#3E2C2A", "#664A40"],
    // Cheeks and wing tips.
    [MAT_ID.BEAR_MUZZLE]: ["#6A1420", "#A8202C", "#DC3C3C", "#F88470"],
    [MAT_ID.BEAR_NOSE_CLAW]: ["#94600C", "#D49418", "#F8C434", "#FFE88C"],
    // Yellow feet.
    [MAT_ID.BOOTS_DARK]: ["#80520C", "#BC8018", "#E8AE2C", "#FCD868"],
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
  const meshes = (bone: LabBoneName) => rig.bones[bone].children.filter((c) => c instanceof THREE.Mesh);
  const plain = meshes("head");
  const groups = new Map<LabBoneName, THREE.Group>();
  const add = (geom: THREE.BufferGeometry, id: MatIdValue, pos: Vec3, rot: Vec3 = [0, 0, 0], scale: Vec3 = [1, 1, 1], bone: LabBoneName = "head") => {
    let group = groups.get(bone);
    if (!group) {
      groups.set(bone, (group = new THREE.Group()));
      rig.bones[bone].add(group);
    }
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

  if (head === "imp" || head === "boxer_imp") {
    add(ball(0.136), SKIN, [0, 0.145, 0], undefined, [0.98, 1.04, 0.98]);
    // Short slicked-back hair; the sweep ends in a widow's peak on the forehead.
    add(ball(0.141), HAIR, [0, 0.176, 0.034], undefined, [0.96, 0.92, 0.98]);
    brow(0.145, 0.142, [80, 34], [0.075, 0.018]);
    // The boxer's horns are shorter: the headguard already makes his head big.
    const tip = head === "boxer_imp" ? 0.375 : 0.415;
    for (const s of [-1, 1] as const) {
      // Horn: one smooth taper that leaves the skull sideways and turns up.
      const from = new THREE.Vector3(s * 0.07, 0.25, 0);
      const horn = new THREE.QuadraticBezierCurve3(
        from, new THREE.Vector3(s * 0.152, 0.285, 0), new THREE.Vector3(s * 0.142, tip, -0.01));
      for (let i = 0; i <= 14; i += 1) {
        const p = horn.getPoint(i / 14);
        add(ball(0.046 - 0.033 * (i / 14)), LIGHT, [p.x, p.y, p.z]);
      }
      // Long pointed ear.
      add(cone(0.046, 0.12), SKIN, [s * 0.168, 0.16, 0.01], [0, 0, -s * 1.2], [1, 1, 0.6]);
    }
    if (head === "boxer_imp") {
      // Padded headguard: a band over the brow, a strap over the crown, one down each cheek.
      add(new THREE.TorusGeometry(0.128, 0.034, 10, 28), NOSE, [0, 0.215, 0.004], [Math.PI / 2 - 0.12, 0, 0]);
      add(new THREE.TorusGeometry(0.134, 0.028, 10, 28, Math.PI), NOSE, [0, 0.165, 0.012], [0, Math.PI / 2, 0]);
      add(ball(0.1), NOSE, [0, 0.15, 0.062], undefined, [1.16, 1, 0.95]);
      for (const s of [-1, 1] as const) add(ball(0.05), NOSE, [s * 0.112, 0.112, -0.05], undefined, [0.62, 1.25, 0.95]);
      for (const side of ["foreArmL", "foreArmR"] as const) {
        const inward = side === "foreArmL" ? 1 : -1;
        plain.push(...meshes(side).slice(1));
        add(new THREE.CylinderGeometry(0.04, 0.046, 0.17, 12), SKIN, [inward * 0.006, -0.1, 0], undefined, undefined, side);
        add(new THREE.CylinderGeometry(0.047, 0.044, 0.05, 12), LIGHT, [inward * 0.014, -0.195, 0], undefined, undefined, side);
        add(ball(0.056), NOSE, [inward * 0.036, -0.262, -0.008], undefined, [0.98, 0.96, 1.05], side);
      }
    }
  } else if (head === "blue_lion") {
    // A full mane round the face, small round ears, broad muzzle.
    add(ball(0.13), SKIN, [0, 0.16, -0.03], undefined, [1, 1.02, 0.95]);
    add(ball(0.158), HAIR, [0, 0.165, 0.045], undefined, [1.02, 1.04, 0.86]);
    add(new THREE.TorusGeometry(0.128, 0.044, 10, 28), HAIR, [0, 0.168, -0.014]);
    for (let i = 0; i < 11; i += 1) {
      // Pointed tufts from one cheek over the crown to the other, a gap under the chin.
      const a = ((-54 + i * 28.8) * Math.PI) / 180;
      const r = i % 2 ? 0.176 : 0.186;
      add(cone(0.05, 0.1, 10), HAIR, [Math.cos(a) * r * 0.96, 0.168 + Math.sin(a) * r * 0.94, -0.006], [0, 0, a - Math.PI / 2 - 0.25], [1, 1, 0.8]);
    }
    for (const [x, y, z, r] of [[0, 0.05, 0.1, 0.07], [-0.06, 0.07, 0.09, 0.06], [0.06, 0.07, 0.09, 0.06]] as const) add(ball(r), HAIR, [x, y, z]);
    add(ball(0.064), LIGHT, [0, 0.112, -0.128], undefined, [1.24, 0.82, 0.85]);
    add(ball(0.022), NOSE, [0, 0.142, -0.182], undefined, [1.4, 0.85, 0.7]);
    for (const s of [-1, 1] as const) {
      add(ball(0.04), SKIN, [s * 0.098, 0.284, -0.016], undefined, [1, 1, 0.6]);
      add(ball(0.022), NOSE, [s * 0.097, 0.282, -0.036], undefined, [1, 1, 0.6]);
    }
    // Tail with a tuft, down one side.
    for (let i = 0; i <= 12; i += 1) {
      const t = i / 12;
      add(ball(i > 9 ? 0.04 : 0.024), i > 9 ? HAIR : SKIN, [0.02 + 0.18 * t, 0.01 - 0.17 * Math.sin(Math.PI * t * 0.86), 0.15 - 0.03 * t], undefined, undefined, "pelvis");
    }
  } else if (head === "royal_guard") {
    // Open steel helmet with cheek plates, crown round the brow.
    add(ball(0.13), SKIN, [0, 0.145, 0], undefined, [0.93, 1.1, 0.96]);
    add(ball(0.146), LIGHT, [0, 0.182, 0.024], undefined, [0.98, 0.98, 1]);
    for (const s of [-1, 1] as const) add(ball(0.066), LIGHT, [s * 0.119, 0.102, -0.012], undefined, [0.42, 1.2, 1.05]);
    add(ball(0.09), LIGHT, [0, 0.068, 0.06], undefined, [1.24, 0.75, 0.85]);
    add(new THREE.CylinderGeometry(0.142, 0.136, 0.05, 24), HAIR, [0, 0.262, 0.006], [-0.1, 0, 0]);
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const [x, z] = [Math.cos(a) * 0.128, 0.006 + Math.sin(a) * 0.128];
      add(cone(0.034, 0.085, 8), HAIR, [x, 0.305, z]);
      add(ball(0.015), HAIR, [x, 0.352, z]);
    }
    for (const x of [-0.075, 0, 0.075]) add(ball(0.017), NOSE, [x, 0.258, -0.13 + Math.abs(x) * 0.35]);
  } else if (head === "red_heron") {
    // Long neck, narrow head, dagger beak, a mop of dark curls.
    add(new THREE.CylinderGeometry(0.056, 0.064, 0.14, 14), SKIN, [0, 0.055, 0]);
    add(ball(0.122), SKIN, [0, 0.168, 0], undefined, [0.96, 1.06, 1]);
    for (const s of [-1, 1] as const) add(ball(0.024), LIGHT, [s * 0.076, 0.086, -0.082]);
    add(cone(0.034, 0.2, 14), NOSE, [0, 0.093, -0.195], [-Math.PI / 2 - 0.12, 0, 0], [1.1, 1, 0.8]);
    add(ball(0.126), HAIR, [0, 0.212, 0.026], undefined, [0.98, 0.84, 0.98]);
    for (let i = 0; i < 26; i += 1) {
      // Even spread of curls over the crown, sides and back.
      const y = 1 - (i / 25) * 1.05;
      const a = i * 2.4;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
      if (z < -0.55 && y < 0.5) continue;
      add(ball(0.034), HAIR, [x * 0.124, 0.205 + y * 0.108, 0.018 + z * 0.124]);
    }
    // Wings for forearms: white with red tips, tucked in like the flippers.
    for (const side of ["foreArmL", "foreArmR"] as const) {
      const inward = side === "foreArmL" ? 1 : -1;
      plain.push(...meshes(side).slice(1));
      add(ball(0.155), SKIN, [inward * 0.018, -0.13, 0], undefined, [0.4, 1, 0.22], side);
      for (const [x, y, h] of [[0.022, -0.25, 0.1], [-0.006, -0.265, 0.11], [0.048, -0.225, 0.09]] as const) {
        add(cone(0.026, h, 8), LIGHT, [inward * x, y, 0], [Math.PI, 0, 0], [1, 1, 0.6], side);
      }
    }
  } else if (head === "sky_seven") {
    add(ball(0.132), SKIN, [0, 0.145, 0], undefined, [0.95, 1.08, 0.96]);
    for (const s of [-1, 1] as const) add(ball(0.03), SKIN, [s * 0.125, 0.14, 0]);
    // Clipped back and sides, then a gelled top that stands up at the front.
    add(ball(0.135), LIGHT, [0, 0.172, 0.022], undefined, [0.97, 0.9, 1]);
    add(ball(0.128), HAIR, [0, 0.215, 0.012], undefined, [0.9, 0.7, 1.04]);
    // One quiff: overlapping clumps, highest over the forehead.
    for (const [x, y, z, r] of [
      [-0.05, 0.285, -0.05, 0.062], [0.03, 0.305, -0.055, 0.068], [0.07, 0.275, -0.03, 0.05],
      [-0.03, 0.275, 0.02, 0.06], [0.035, 0.28, 0.02, 0.058],
    ] as const) add(ball(r), HAIR, [x, y, z], [-0.35, 0, -0.3], [0.9, 1.05, 1]);
    add(cone(0.05, 0.1, 10), HAIR, [0.05, 0.36, -0.06], [-0.2, 0, -0.55]);
  } else if (head === "penguin") {
    // Round head, white mask, the widow's peak of the cap between the eyes.
    add(ball(0.146), SKIN, [0, 0.158, 0], undefined, [1, 1.02, 1]);
    for (const s of [-1, 1] as const) {
      add(ball(0.082), LIGHT, [s * 0.05, 0.152, -0.076], undefined, [0.86, 1, 0.9]);
      add(ball(0.05), HAIR, [s * 0.112, 0.092, 0.012], undefined, [0.8, 1.15, 1.2]);
    }
    add(ball(0.08), LIGHT, [0, 0.095, -0.07], undefined, [1.2, 0.7, 0.9]);
    add(cone(0.042, 0.13, 14), NOSE, [0, 0.112, -0.19], [-Math.PI / 2, 0, 0], [1.25, 1, 0.72]);
    // Flippers for forearms and hands, tucked in to stay inside the human outline, and a short stiff tail.
    for (const side of ["foreArmL", "foreArmR"] as const) {
      plain.push(...meshes(side).slice(1));
      add(ball(0.17), SKIN, [side === "foreArmL" ? 0.018 : -0.018, -0.15, 0], undefined, [0.37, 1, 0.2], side);
    }
    add(cone(0.07, 0.15, 12), SKIN, [0, -0.09, 0.15], [2.6, 0, 0], [1, 1, 0.5], "pelvis");
  } else if (head === "samba_star") {
    add(ball(0.132), SKIN, [0, 0.145, 0], undefined, [0.95, 1.08, 0.96]);
    // Long wavy hair to the shoulders, held by a headband.
    add(ball(0.14), HAIR, [0, 0.19, 0.022], undefined, [0.99, 0.88, 1.02]);
    for (const s of [-1, 1] as const) {
      for (const [x, y, z, r] of [
        [0.112, 0.13, 0.04, 0.046], [0.118, 0.068, 0.05, 0.043], [0.108, 0.012, 0.06, 0.038], [0.092, -0.034, 0.068, 0.03],
      ] as const) add(ball(r), HAIR, [s * x, y, z]);
    }
    for (const [x, y, r] of [[-0.05, 0.1, 0.07], [0.05, 0.1, 0.07], [0, 0.045, 0.066]] as const) add(ball(r), HAIR, [x, y, 0.082]);
    add(new THREE.TorusGeometry(0.131, 0.019, 8, 28), LIGHT, [0, 0.212, -0.002], [Math.PI / 2 - 0.16, 0, 0], [1, 1.04, 1]);
  } else if (head === "cool_blue") {
    add(ball(0.13), SKIN, [0, 0.145, 0], undefined, [0.93, 1.12, 0.96]);
    for (const s of [-1, 1] as const) add(ball(0.031), SKIN, [s * 0.122, 0.14, 0]);
    add(ball(0.133), LIGHT, [0, 0.172, 0.024], undefined, [0.95, 0.9, 1]);
    // Soft crop, combed forward into a short fringe.
    add(ball(0.13), HAIR, [0, 0.222, 0.004], undefined, [0.94, 0.66, 1.04]);
    for (const [x, y, z, r] of [
      [-0.075, 0.238, -0.088, 0.04], [-0.028, 0.243, -0.108, 0.043], [0.024, 0.248, -0.108, 0.042], [0.07, 0.25, -0.085, 0.038],
      [-0.03, 0.288, -0.02, 0.05], [0.04, 0.285, 0.01, 0.046],
    ] as const) add(ball(r), HAIR, [x, y, z], [0, 0, 0.35], [1.1, 0.85, 1]);
  } else if (head === "gorilla") {
    // High crowned skull, bare face with a heavy brow, wide muzzle.
    add(ball(0.144), SKIN, [0, 0.165, 0.004], undefined, [1.02, 1.05, 1]);
    add(ball(0.104), LIGHT, [0, 0.158, -0.064], undefined, [1.06, 0.78, 0.92]);
    add(ball(0.08), LIGHT, [0, 0.088, -0.092], undefined, [1.24, 0.78, 0.9]);
    add(ball(0.05), SKIN, [-0.05, 0.222, -0.115], undefined, [1.3, 0.42, 0.6]);
    add(ball(0.05), SKIN, [0.05, 0.222, -0.115], undefined, [1.3, 0.42, 0.6]);
    for (const s of [-1, 1] as const) {
      add(ball(0.013), NOSE, [s * 0.02, 0.112, -0.165]);
      add(ball(0.033), LIGHT, [s * 0.142, 0.15, 0.012], undefined, [0.6, 1, 0.8]);
    }
    // Hair swept back from the forehead into a short tail at the neck.
    add(ball(0.13), HAIR, [0, 0.244, 0.03], undefined, [0.9, 0.62, 1.02]);
    add(ball(0.05), HAIR, [0, 0.2, 0.142], undefined, [0.9, 0.9, 0.8]);
    for (const [y, z, r] of [[0.14, 0.165, 0.04], [0.085, 0.168, 0.036], [0.035, 0.16, 0.028]] as const) add(ball(r), HAIR, [0, y, z]);
    // Heavy forearms and fists, tucked in to stay inside the human outline.
    for (const side of ["foreArmL", "foreArmR"] as const) {
      const inward = side === "foreArmL" ? 1 : -1;
      plain.push(...meshes(side).slice(1));
      add(ball(0.1), SKIN, [inward * 0.016, -0.11, 0], undefined, [0.54, 1.2, 0.72], side);
      add(ball(0.056), SKIN, [inward * 0.034, -0.262, -0.012], undefined, [0.96, 0.92, 1.05], side);
    }
  } else if (head === "dino_blast") {
    // Blunt snout with nostrils, a row of plates from the forehead down the neck.
    add(ball(0.142), SKIN, [0, 0.172, 0.004], undefined, [0.98, 1, 1]);
    add(ball(0.088), SKIN, [0, 0.118, -0.1], undefined, [1.16, 0.74, 1.05]);
    add(ball(0.082), LIGHT, [0, 0.083, -0.094], undefined, [1.16, 0.56, 1.04]);
    for (const s of [-1, 1] as const) {
      add(ball(0.012), NOSE, [s * 0.036, 0.15, -0.178]);
      add(ball(0.045), SKIN, [s * 0.066, 0.262, -0.07], undefined, [1, 0.8, 1]);
    }
    for (const [deg, h] of [[58, 0.06], [90, 0.085], [122, 0.09], [152, 0.08], [182, 0.065]] as const) {
      const a = (deg * Math.PI) / 180;
      add(cone(0.048, h, 8), HAIR, [0, 0.172 + Math.sin(a) * 0.166, -Math.cos(a) * 0.166], [a - Math.PI / 2, 0, 0], [0.8, 1, 1]);
    }
    for (const side of ["foreArmL", "foreArmR"] as const) {
      const inward = side === "foreArmL" ? 1 : -1;
      for (const x of [-0.03, 0, 0.03]) add(cone(0.014, 0.05, 6), HAIR, [inward * 0.004 + x * 0.8, -0.335, -0.012], [Math.PI, 0, 0], undefined, side);
    }
    // Thick tail that leaves the waistband and swings out to one side, plates on top.
    for (let i = 0; i <= 14; i += 1) {
      const t = i / 14;
      const at = [0.02 + 0.25 * t * t, 0.03 - 0.36 * t + 0.14 * t * t, 0.07 + 0.03 * t] as const;
      add(ball(0.09 - 0.068 * t), SKIN, at, undefined, undefined, "pelvis");
      if (i % 4 === 1) add(cone(0.034 - 0.014 * t, 0.07, 8), HAIR, [at[0] - 0.01, at[1] + 0.02, at[2] + 0.1 - 0.07 * t], [1.25, 0, 0], undefined, "pelvis");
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
    for (const group of groups.values()) group.visible = mascot;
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

/** Things only a skin's own celebration poses need. The session that calls this bakes nothing else. */
export function addSignatureProps(
  rig: CharacterRigInstance,
  skin: MascotHead | "playmaker" | "bear",
  materials: Readonly<Record<MatIdValue, THREE.Material>>
): void {
  const add = (bone: LabBoneName, geom: THREE.BufferGeometry, id: MatIdValue, pos: Vec3, rot: Vec3 = [0, 0, 0]) => {
    rig.disposables.push(geom);
    const m = new THREE.Mesh(geom, materials[id]);
    m.position.set(...pos);
    m.rotation.set(...rot);
    rig.bones[bone].add(m);
  };
  const cone = (r: number, h: number) => new THREE.ConeGeometry(r, h, 8);
  const rod = (r: number, h: number) => new THREE.CylinderGeometry(r, r, h, 10);
  if (skin === "imp") {
    // Trident across the right fist: upright whenever the forearm points forward.
    const { BEAR_NOSE_CLAW: GOLD } = MAT_ID;
    const up: Vec3 = [-Math.PI / 2, 0, 0];
    add("foreArmR", rod(0.018, 1.36), GOLD, [0, -0.262, 0.24], up);
    // The fork is turned a little about the shaft, so it is broad to us both raised and planted.
    const turn = -0.6;
    add("foreArmR", rod(0.018, 0.26), GOLD, [0, -0.262, -0.44], [0, 0, Math.PI / 2 + turn]);
    for (const [x, h] of [[-0.12, 0.17], [0, 0.25], [0.12, 0.17]] as const) {
      const [fx, fy] = [x * Math.cos(turn), -0.262 + x * Math.sin(turn)];
      add("foreArmR", rod(0.016, h), GOLD, [fx, fy, -0.44 - h / 2], up);
      add("foreArmR", cone(0.038, 0.09), GOLD, [fx, fy, -0.47 - h], up);
    }
  }
  if (skin === "wildcat" || skin === "blue_lion") {
    // Claws out.
    for (const bone of ["foreArmL", "foreArmR"] as const) for (const x of [-0.032, 0, 0.032]) {
      add(bone, cone(0.019, 0.11), MAT_ID.BEAR_MUZZLE, [x, -0.345, -0.014], [Math.PI, 0, 0]);
    }
  }
  if (skin === "playmaker") {
    // Index fingers.
    for (const bone of ["foreArmL", "foreArmR"] as const) add(bone, new THREE.CylinderGeometry(0.017, 0.02, 0.1, 8), MAT_ID.SKIN, [0, -0.355, -0.01]);
  }
}
