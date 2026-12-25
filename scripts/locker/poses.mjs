import * as THREE from "three";
import {
  OptionABakerSession,
  downsampleGbufByMode,
  resolveIdGridToPixelBuffer,
} from "../../scripts/option-a-baker/baker";
import {
  parsePoseRow,
  authoredToRigPose,
} from "../../scripts/option-a-baker/poseTables";
import { cleanAndReapplyOutline } from "../../src/engine/stage/optionAPixelOps";
// A lone pixel inside one flat colour reads as dirt on a face this large.
const despeckle = ({ data, width, height }) => {
  const at = (x, y) => {
    const i = (y * width + x) * 4;
    return data[i + 3] ? (data[i] << 16) | (data[i + 1] << 8) | data[i + 2] : -1;
  };
  for (let y = 1; y < height - 1; y++)
    for (let x = 1; x < width - 1; x++) {
      const near = at(x, y - 1);
      if (near < 0 || at(x, y) === near) continue;
      if ([at(x - 1, y), at(x + 1, y), at(x, y + 1)].some((c) => c !== near)) continue;
      data.set([near >> 16, (near >> 8) & 255, near & 255, 255], (y * width + x) * 4);
    }
};
const raster = (poses, o, mascotHead) => {
  const s = new OptionABakerSession(mascotHead);
  const out = [];
  const dl = s.scene.children.find((c) => c.isDirectionalLight);
  dl.position
    .set(...o.light)
    .normalize()
    .multiplyScalar(30);
  const a = (o.pitch * Math.PI) / 180;
  s.orthoCam.position.set(0, Math.sin(a) * 7, Math.cos(a) * 7);
  s.orthoCam.lookAt(0, 0, 0);
  s.orthoCam.updateMatrixWorld(true);
  s.configureOrthoCamera(o.cw, o.ch, o.ax, o.ay, o.ppm);
  for (const [name, rig] of [
    ["human", s.humanRig],
    ["bear", s.bearRig],
  ].slice(0, mascotHead ? 1 : 2))
    for (const q of poses) {
      s.applyPoseClampedToGround(rig, authoredToRigPose(parsePoseRow(q.row)));
      // seat-lock: pelvis never moves, feet are IK targets on the floor
      for (const side of ["L", "R"]) {
        rig.bones["foot" + side].scale.set(0.91, 0.92, 0.8);
        const shoulder = rig.bones["upperArm" + side];
        shoulder.position.y = 0.153;
        shoulder.children
          .filter((c) => c.isMesh)
          .slice(0, 2)
          .forEach((c) => c.scale.set(0.9, 0.9, 0.9));
      }
      if (name === "human") {
        // Seated, the standing torso shows a step between chest and belly. Fill the waist.
        const [belly, chest] = rig.torsoJerseyMeshes;
        belly.scale.set(1.17, 1.12, 0.94);
        belly.position.y = 0.015;
        chest.scale.set(1.12, 1, 0.8);
      }
      rig.bones.pelvis.position.y = 0.55;
      rig.root.updateMatrixWorld(true);
      const yaw = new THREE.Quaternion().setFromAxisAngle(
        new THREE.Vector3(0, 1, 0),
        (150 * Math.PI) / 180,
      );
      const leg = (side, sx, heel) => {
        const th = rig.bones["thigh" + side],
          sh = rig.bones["shin" + side],
          ft = rig.bones["foot" + side];
        const S = th.getWorldPosition(new THREE.Vector3());
        const T = new THREE.Vector3(
          sx * (name === "bear" ? 1.12 : 1) + heel * 0.016,
          0.093 + heel * 0.039,
          -0.42 - heel * 0.022,
        ).applyQuaternion(yaw);
        const L1 = 0.43,
          L2 = 0.41;
        const d = T.clone().sub(S);
        const D = Math.min(d.length(), L1 + L2 - 0.003);
        d.normalize();
        const pole = new THREE.Vector3(sx * 0.5, 1, -0.8).applyQuaternion(yaw);
        pole.addScaledVector(d, -pole.dot(d)).normalize();
        const c = (L1 * L1 + D * D - L2 * L2) / (2 * L1 * D),
          sn = Math.sqrt(Math.max(0, 1 - c * c));
        const K = S.clone()
          .addScaledVector(d, L1 * c)
          .addScaledVector(pole, L1 * sn);
        const set = (b, w) => {
          const pi = b.parent
            .getWorldQuaternion(new THREE.Quaternion())
            .invert();
          b.quaternion.copy(pi.multiply(w));
          b.updateMatrixWorld(true);
        };
        // keep limb front (-Z) up/forward: basis y = -dir, z = -front
        const basis = (dir, front) => {
          const y = dir.clone().negate().normalize();
          const z = front.clone().negate();
          z.addScaledVector(y, -z.dot(y)).normalize();
          const x = new THREE.Vector3().crossVectors(y, z);
          return new THREE.Quaternion().setFromRotationMatrix(
            new THREE.Matrix4().makeBasis(x, y, z),
          );
        };
        set(th, basis(K.clone().sub(S), new THREE.Vector3(0, 1, 0)));
        set(
          sh,
          basis(
            T.clone().sub(K),
            new THREE.Vector3(0, 0, -1).applyQuaternion(yaw),
          ),
        );
        const toe = yaw
          .clone()
          .multiply(
            new THREE.Quaternion().setFromEuler(
              new THREE.Euler(-heel * 0.29, -sx * 1.6, 0, "YXZ"),
            ),
          );
        set(ft, toe);
      };
      leg("L", -0.2, q.heelL ?? 0);
      leg("R", 0.17, q.heelR ?? 0);
      const arm = (side, h) => {
        if (!h) return;
        const ua = rig.bones["upperArm" + side],
          fa = rig.bones["foreArm" + side];
        const L1 = name === "bear" ? 0.27 : 0.28,
          L2 = name === "bear" ? 0.27 : 0.28;
        const S = new THREE.Vector3();
        ua.getWorldPosition(S);
        const T = rig.bones[h.bone]
          ? rig.bones[h.bone].localToWorld(new THREE.Vector3(...h.p))
          : new THREE.Vector3(...h.p);
        const d = T.clone().sub(S);
        const D = Math.min(d.length(), L1 + L2 - 0.004);
        d.normalize();
        const pole = new THREE.Vector3(...h.pole).applyQuaternion(
          rig.bones.pelvis.getWorldQuaternion(new THREE.Quaternion()),
        );
        pole.addScaledVector(d, -pole.dot(d)).normalize();
        const c = (L1 * L1 + D * D - L2 * L2) / (2 * L1 * D),
          sn = Math.sqrt(Math.max(0, 1 - c * c));
        const E = S.clone()
          .addScaledVector(d, L1 * c)
          .addScaledVector(pole, L1 * sn);
        const H = S.clone().addScaledVector(d, D);
        const set = (b, dir) => {
          const w = new THREE.Quaternion().setFromUnitVectors(
            new THREE.Vector3(0, -1, 0),
            dir.normalize(),
          );
          const pi = b.parent
            .getWorldQuaternion(new THREE.Quaternion())
            .invert();
          b.quaternion.copy(pi.multiply(w));
          b.updateMatrixWorld(true);
        };
        set(ua, E.clone().sub(S));
        set(fa, H.clone().sub(E));
      };
      arm("L", q.l);
      arm("R", q.r);
      const buf = resolveIdGridToPixelBuffer(
        downsampleGbufByMode(
          s.renderRigToSupersampledGbuf(rig, o.cw, o.ch),
          o.cw,
          o.ch,
        ),
        s.ramps,
      );
      cleanAndReapplyOutline(buf);
      despeckle(buf);
      const pt = (b) => {
        const v = s.projectObjectToCell(b, o.cw, o.ch);
        return [Math.round(v.x), Math.round(v.y)];
      };
      out.push({
        id: q.id,
        rig: name,
        rgba: buf.data,
        head: pt(rig.foreheadProbe),
        chest: pt(rig.bones.chest),
      });
    }
  s.dispose();
  return out;
};
const hand = (bone, p, pole) => ({ bone, p, pole });
const l = hand("thighL", [0, -0.255, -0.108], [-1, -0.2, 0.45]),
  r = hand("thighR", [0, -0.255, -0.11], [1, -0.2, 0.45]);
const poses = [];
function pose(
  id,
  spine = "2,150,0 -5 -4 3,20,0",
  left = l,
  right = r,
  heelR = 0,
) {
  poses.push({
    id,
    row: "-0.42 | " + spine + " | 0 0 0 0 | 84,0,-15 -82 0 | 84,0,13 -82 0",
    l: left,
    r: right,
    heelR,
  });
}
pose("rest");
pose("half", "2,150,0 -3 -2 2,20,0");
pose("inhale", "2,150,0 -1 1 1,20,0");
pose("belly", "2,150,0 4 3 1,20,0");
pose("heel", undefined, l, r, 1);
const rub = (x, y) => hand("chest", [x, y, -0.23], [1, -0.5, 0.1]);
pose("lift", "2,150,0 -4 -3 0,20,0", l, rub(0.16, -0.14));
pose("pat", "2,150,0 0 2 0,24,0", l, rub(0.04, 0.06));
pose(
  "away",
  "2,150,0 -2 1 1,23,0",
  l,
  hand("chest", [0.08, 0.01, -0.33], [1, -0.6, 0]),
);
const hem = (y) => hand("chest", [-0.04, y, -0.21], [-1, -0.6, 0]);
pose("glance", "2,150,0 -5 -5 -7,18,0", hem(-0.14));
pose("look", "2,150,0 -5 -6 -15,16,0", hem(0.02));
pose("nod", "2,150,0 -6 -8 -21,16,0", hem(0.04));
pose("bend", "2,150,0 -16 -11 5,20,0");
const sock = (id, a, b, c, h) =>
  pose(
    id,
    `2,150,0 ${a} ${b} ${c},20,0`,
    hand("shinR", [-0.075, h, -0.055], [-1, 0.1, 0.3]),
    hand("shinR", [0.08, h, -0.04], [1, 0.1, 0.3]),
  );
sock("down", -26, -19, 18, 0.01);
sock("tug", -34, -25, 22, -0.1);
sock("pull", -32, -23, 22, -0.055);
pose("elbow", "2,150,0 -5 -3 2,22,-4", l, rub(0.29, 0.13));
for (const [id, h] of [
  ["ear", 0.25],
  ["scratch", 0.19],
])
  pose(
    id,
    "2,150,0 -4 -4 2,22,-10",
    l,
    hand("head", [0.21, h, 0.025], [1, 0.2, -0.2]),
  );
pose(
  "reach",
  "2,150,0 -7,0,-10 -7,0,-6 -5,20,0",
  hand("pelvis", [-0.43, -0.02, -0.05], [-1, 0.3, 0]),
  r,
);
pose(
  "gather",
  "2,150,0 -9 -7 -5,20,0",
  hand("pelvis", [-0.28, 0.06, -0.31], [-1, 0, 0]),
  hand("pelvis", [0.13, 0.05, -0.31], [1, 0, 0]),
);
/** `mascotHead` (PB06): only the human poses, with that head. Same cells, so frames.json fits. */
export function bake(mascotHead = null) {
  const cw = 128,
    ch = 150;
  const data = raster(poses, {
    cw,
    ch,
    ax: 64,
    ay: 134,
    ppm: 76,
    pitch: 10,
    light: [-0.5, 0.75, 0.5],
  }, mascotHead);
  const canvas = document.createElement("canvas");
  canvas.width = 8 * cw;
  canvas.height = ch * Math.ceil(data.length / 8);
  const ctx = canvas.getContext("2d");
  // Reject clipped poses, oversized figures, and any drift of a planted boot.
  const rest = new Map();
  const frames = {};
  data.forEach(({ rgba, id, rig, head, chest }, i) => {
    if (id === "rest") rest.set(rig, rgba);
    const reference = rest.get(rig);
    let left = cw,
      right = 0,
      top = ch,
      bottom = 0;
    for (let p = 0; p < rgba.length; p += 4) {
      const col = (p / 4) % cw,
        row = Math.floor(p / 4 / cw);
      if (
        row >= 116 &&
        (id !== "heel" || col >= 46) &&
        rgba[p + 3] !== reference[p + 3]
      )
        throw new Error(rig + " " + id + " shifted boot");
      if (!rgba[p + 3]) continue;
      left = Math.min(left, col);
      right = Math.max(right, col);
      top = Math.min(top, row);
      bottom = Math.max(bottom, row);
    }
    if (
      !left ||
      !top ||
      right >= cw - 1 ||
      bottom >= ch - 1 ||
      right - left >= 96 ||
      bottom - top >= (mascotHead ? 136 : 128) // horns and ears stand above the hair
    )
      throw new Error(rig + " " + id + " exceeds seated bounds");
    const x = (i % 8) * cw,
      y = Math.floor(i / 8) * ch;
    ctx.putImageData(new ImageData(new Uint8ClampedArray(rgba), cw, ch), x, y);
    frames[rig + "-" + id] = {
      x,
      y,
      head: head[0],
      brow: head[1],
      stripe: chest[0],
    };
  });
  return { png: canvas.toDataURL(), frames };
}
