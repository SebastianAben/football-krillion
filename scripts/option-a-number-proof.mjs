#!/usr/bin/env node
/**
 * Option A back-number + bear proof sheets (docs/pb04-animation-revision-spec.md §H).
 *
 * Usage:
 *   node scripts/option-a-number-proof.mjs [atlasDir] [outDir] [oldAtlasDir]
 *     atlasDir     default public/art/sprites/option-a
 *     outDir       default docs/pb04-revision-proof
 *     oldAtlasDir  optional: adds an old -> new bear comparison sheet (proof-bear-before-after.png)
 *
 * Every strip is rendered through the REAL runtime path (`recolorOptionAFrameBuffer` +
 * `selectOptionAFrame`, loaded from src/ through Vite SSR), sampled every 1/60 s and de-duplicated
 * to the distinct consecutive frames of each clip. Human = "Playmaker #10" kit, bear = "Bear #10"
 * blue kit (the synthetic fixtures the user equips in debug mode). A green bar under a frame means
 * the number is stamped, a grey bar means the baked rule hides it.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync, inflateSync } from "node:zlib";
import { createServer as createViteServer } from "vite";

const ROOT = resolve(fileURLToPath(new URL(".", import.meta.url)), "..");
const ATLAS_DIR = resolve(process.argv[2] ?? join(ROOT, "public/art/sprites/option-a"));
const OUT_DIR = resolve(process.argv[3] ?? join(ROOT, "docs/pb04-revision-proof"));
const OLD_DIR = process.argv[4] ? resolve(process.argv[4]) : null;

// ---------------------------------------------------------------- PNG io (RGBA 8-bit only)
const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) c = CRC[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function encodePng(w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y += 1) {
    raw[y * (w * 4 + 1)] = 0;
    Buffer.from(rgba.buffer, rgba.byteOffset + y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
function decodePng(path) {
  const buf = readFileSync(path);
  const w = buf.readUInt32BE(16);
  const h = buf.readUInt32BE(20);
  if (buf[25] !== 6 || buf[24] !== 8) throw new Error(`${path}: expected 8-bit RGBA`);
  let off = 8;
  const idats = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString("ascii", off + 4, off + 8);
    if (type === "IDAT") idats.push(buf.subarray(off + 8, off + 8 + len));
    off += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idats));
  const out = new Uint8ClampedArray(w * h * 4);
  const stride = w * 4;
  let prev = new Uint8Array(stride);
  for (let y = 0; y < h; y += 1) {
    const f = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const cur = new Uint8Array(stride);
    for (let x = 0; x < stride; x += 1) {
      const a = x >= 4 ? cur[x - 4] : 0;
      const b = prev[x];
      const c = x >= 4 ? prev[x - 4] : 0;
      let v = line[x];
      if (f === 1) v += a;
      else if (f === 2) v += b;
      else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      cur[x] = v & 255;
    }
    out.set(cur, y * stride);
    prev = cur;
  }
  return { width: w, height: h, data: out };
}

// ---------------------------------------------------------------- tiny canvas + 3x5 label font
const FONT = {
  A: "010101111101101", B: "110101110101110", C: "011100100100011", D: "110101101101110",
  E: "111100110100111", F: "111100110100100", G: "011100101101011", H: "101101111101101",
  I: "111010010010111", J: "001001001101010", K: "101101110101101", L: "100100100100111",
  M: "101111111101101", N: "110101101101101", O: "010101101101010", P: "110101110100100",
  Q: "010101101011001", R: "110101110101101", S: "011100010001110", T: "111010010010010",
  U: "101101101101111", V: "101101101101010", W: "101101111111101", X: "101101010101101",
  Y: "101101010010010", Z: "111001010100111", 0: "111101101101111", 1: "010110010010111",
  2: "111001111100111", 3: "111001111001111", 4: "101101111001001", 5: "111100111001111",
  6: "111100111101111", 7: "111001010010010", 8: "111101111101111", 9: "111101111001111",
  _: "000000000000111", "-": "000000111000000", ">": "100010001010100", "#": "101111101111101",
  "(": "010100100100010", ")": "010001001001010", ".": "000000000000010", "/": "001001010100100",
  " ": "000000000000000", ":": "000010000010000",
};
class Canvas {
  constructor(w, h, bg) {
    this.w = w;
    this.h = h;
    this.data = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i += 1) this.data.set(bg, i * 4);
  }
  px(x, y, c) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.data.set(c, (y * this.w + x) * 4);
  }
  rect(x, y, w, h, c) {
    for (let j = 0; j < h; j += 1) for (let i = 0; i < w; i += 1) this.px(x + i, y + j, c);
  }
  text(x, y, str, c, s = 2) {
    let cx = x;
    for (const ch of str.toUpperCase()) {
      const g = FONT[ch] ?? FONT[" "];
      for (let r = 0; r < 5; r += 1)
        for (let k = 0; k < 3; k += 1) if (g[r * 3 + k] === "1") this.rect(cx + k * s, y + r * s, s, s, c);
      cx += 4 * s;
    }
  }
  /** Alpha-composite a PixelBuffer region at integer scale. */
  blit(src, sx, sy, sw, sh, dx, dy, scale) {
    for (let y = 0; y < sh; y += 1)
      for (let x = 0; x < sw; x += 1) {
        const i = ((sy + y) * src.width + (sx + x)) * 4;
        if ((src.data[i + 3] ?? 0) < 128) continue;
        const c = [src.data[i], src.data[i + 1], src.data[i + 2], 255];
        this.rect(dx + x * scale, dy + y * scale, scale, scale, c);
      }
  }
  save(path) {
    writeFileSync(path, encodePng(this.w, this.h, this.data));
  }
}

const BG = [24, 40, 30, 255];
const PITCH = [52, 96, 58, 255];
const WHITE = [240, 240, 230, 255];
const ON = [120, 220, 120, 255];
const OFF = [110, 110, 110, 255];

async function main() {
  const vite = await createViteServer({
    root: ROOT,
    logLevel: "error",
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
    resolve: { alias: { "@": resolve(ROOT, "src") } },
  });
  try {
    const atlas = await vite.ssrLoadModule("/src/engine/stage/optionAAtlas.ts");
    const timeline = await vite.ssrLoadModule("/src/engine/stage/optionAFrameTimeline.ts");
    const pixel = await vite.ssrLoadModule("/src/engine/stage/pixelArtFactory.ts");
    const game = await vite.ssrLoadModule("/src/contracts/game.ts");
    const fixtures = await vite.ssrLoadModule("/src/repositories/local/syntheticFixtures.ts");

    const manifest = JSON.parse(readFileSync(join(ATLAS_DIR, "atlas-manifest.json"), "utf8"));
    const skins = Object.values(fixtures).flatMap((v) => (Array.isArray(v) ? v : []));
    const rigByName = (needle) => {
      const skin = skins.find((s) => s && typeof s.name === "string" && s.name.startsWith(needle));
      if (!skin) throw new Error(`fixture skin ${needle} not found`);
      return skin.rig;
    };
    const bodies = [
      { body: "striker", rigKind: "striker", rig: rigByName("Playmaker #10"), label: "HUMAN PLAYMAKER #10" },
      { body: "bear", rigKind: "bear", rig: rigByName("Bear #10"), label: "BEAR #10 BLUE KIT" },
    ];
    const cell = manifest.cell;
    const CROP = { x: 30, y: 18, w: 116, h: 154 };
    const SCALE = 2;
    const TILE_W = CROP.w * SCALE + 4;
    const TILE_H = CROP.h * SCALE + 10;
    const LABEL_W = 300;

    mkdirSync(OUT_DIR, { recursive: true });
    for (const { body, rigKind, rig, label } of bodies) {
      const sheetRaw = decodePng(join(ATLAS_DIR, manifest[body].image));
      const sheet = new pixel.PixelBuffer(sheetRaw.width, sheetRaw.height, sheetRaw.data);
      const cache = new Map();
      const frameBuf = (id, mirrored) => {
        const key = `${id}|${mirrored}`;
        if (!cache.has(key)) {
          cache.set(
            key,
            atlas.recolorOptionAFrameBuffer(sheet, manifest[body].frames[id], cell, rig, { mirrored })
          );
        }
        return cache.get(key);
      };

      // Distinct consecutive frames per clip (normal motion), sampled every tick.
      const rows = [];
      for (const anim of game.GOAL_ANIMATION_LIST) {
        const id = typeof anim === "string" ? anim : anim.id;
        const sched = timeline.buildOptionAAnimationSchedule(id, { rigKind });
        const seq = [];
        for (let t = 0; t <= sched.durationMs + 1e-6; t += 1000 / 60) {
          const sel = timeline.selectOptionAFrame(id, Math.min(sched.durationMs, t), { rigKind });
          const last = seq[seq.length - 1];
          if (!last || last.frameId !== sel.frameId || last.mirror !== sel.mirror) {
            seq.push({ frameId: sel.frameId, mirror: sel.mirror });
          }
        }
        rows.push({ id, seq });
      }
      const maxCols = Math.max(...rows.map((r) => r.seq.length));
      const W = LABEL_W + maxCols * TILE_W + 8;
      const H = 40 + rows.length * (TILE_H + 22);
      const cv = new Canvas(W, H, BG);
      cv.text(8, 10, `${label}: RUNTIME DECAL NUMBER PER CLIP (GREEN = STAMPED)`, WHITE, 3);
      rows.forEach((row, r) => {
        const y0 = 40 + r * (TILE_H + 22);
        cv.text(8, y0 + 8, `${r + 1} ${row.id}`.slice(0, 36), WHITE, 2);
        row.seq.forEach((s, c) => {
          const x0 = LABEL_W + c * TILE_W;
          cv.rect(x0, y0, TILE_W - 4, CROP.h * SCALE, PITCH);
          const buf = frameBuf(s.frameId, s.mirror);
          cv.blit(buf, CROP.x, CROP.y, CROP.w, CROP.h, x0, y0, SCALE);
          const shown = manifest[body].frames[s.frameId].showNumber;
          cv.rect(x0, y0 + CROP.h * SCALE + 2, TILE_W - 4, 5, shown ? ON : OFF);
          cv.text(x0, y0 + CROP.h * SCALE + 9, `${s.frameId}${s.mirror ? " M" : ""}`.slice(0, 28), WHITE, 1);
        });
      });
      const out = join(OUT_DIR, `proof-number-${body === "bear" ? "bear" : "human"}.png`);
      cv.save(out);
      console.log(`wrote ${out} (${W}x${H})`);
    }

    // Kit / number variants on representative frames (bear): 7, 19, stripes, mirrored rabona.
    {
      const sheetRaw = decodePng(join(ATLAS_DIR, manifest.bear.image));
      const sheet = new pixel.PixelBuffer(sheetRaw.width, sheetRaw.height, sheetRaw.data);
      const base = rigByName("Bear #10");
      const variants = [
        { rig: base, tag: "#10 BLUE" },
        { rig: { ...base, jerseyNumber: 7, jerseyPrimaryHex: "#DA291C", jerseySecondaryHex: "#111111" }, tag: "#7 RED" },
        { rig: { ...base, jerseyNumber: 19, jerseyLayer: "jersey_vertical_stripe", jerseyPrimaryHex: "#6CC5F0", jerseySecondaryHex: "#F9F9F6" }, tag: "#19 STRIPE" },
      ];
      const ids = ["idle_0", "windup_34", "smear_instep", "contact_instep", "wrap_follow", "sidefoot_follow", "chest_control", "volley_follow", "lean_back_strike", "header_strike_smear", "rabona_cross_load", "rabona_follow"];
      const W = LABEL_W + ids.length * TILE_W + 8;
      const H = 40 + (variants.length + 1) * (TILE_H + 22);
      const cv = new Canvas(W, H, BG);
      cv.text(8, 10, "BEAR KIT AND NUMBER VARIANTS (LAST ROW: MIRRORED, DIGITS UNFLIPPED)", WHITE, 3);
      const rowsV = [...variants.map((v) => ({ ...v, mirrored: false })), { ...variants[0], tag: "#10 MIRRORED", mirrored: true }];
      rowsV.forEach((v, r) => {
        const y0 = 40 + r * (TILE_H + 22);
        cv.text(8, y0 + 8, v.tag, WHITE, 2);
        ids.forEach((id, c) => {
          const x0 = LABEL_W + c * TILE_W;
          cv.rect(x0, y0, TILE_W - 4, CROP.h * SCALE, PITCH);
          const buf = atlas.recolorOptionAFrameBuffer(sheet, manifest.bear.frames[id], cell, v.rig, { mirrored: v.mirrored });
          cv.blit(buf, CROP.x, CROP.y, CROP.w, CROP.h, x0, y0, SCALE);
          cv.text(x0, y0 + CROP.h * SCALE + 9, id.slice(0, 28), WHITE, 1);
        });
      });
      const out = join(OUT_DIR, "proof-number-variants.png");
      cv.save(out);
      console.log(`wrote ${out} (${W}x${H})`);
    }

    // Bear old -> new, every frame id, raw baked sheet (no recolor).
    if (OLD_DIR) {
      const oldM = JSON.parse(readFileSync(join(OLD_DIR, "atlas-manifest.json"), "utf8"));
      const oldS = decodePng(join(OLD_DIR, oldM.bear.image));
      const newS = decodePng(join(ATLAS_DIR, manifest.bear.image));
      const hum = decodePng(join(ATLAS_DIR, manifest.striker.image));
      const ids = Object.keys(manifest.bear.frames);
      const cols = 13;
      const S1 = 1;
      const tw = CROP.w * S1 * 3 + 12;
      const th = CROP.h * S1 + 14;
      const rowsN = Math.ceil(ids.length / cols);
      const cv = new Canvas(cols * tw + 8, 40 + rowsN * th, BG);
      cv.text(8, 10, "BEAR: OLD (LEFT) / NEW (MIDDLE) / HUMAN REFERENCE (RIGHT), 1X", WHITE, 3);
      ids.forEach((id, k) => {
        const x0 = 4 + (k % cols) * tw;
        const y0 = 40 + Math.floor(k / cols) * th;
        const [ox, oy] = oldM.bear.frames[id].rect;
        const [nx, ny] = manifest.bear.frames[id].rect;
        const [hx, hy] = manifest.striker.frames[id].rect;
        cv.rect(x0, y0, tw - 4, CROP.h * S1, PITCH);
        cv.blit(oldS, ox + CROP.x, oy + CROP.y, CROP.w, CROP.h, x0, y0, S1);
        cv.blit(newS, nx + CROP.x, ny + CROP.y, CROP.w, CROP.h, x0 + CROP.w * S1, y0, S1);
        cv.blit(hum, hx + CROP.x, hy + CROP.y, CROP.w, CROP.h, x0 + CROP.w * S1 * 2, y0, S1);
        cv.text(x0, y0 + CROP.h * S1 + 3, id.slice(0, 30), WHITE, 1);
      });
      const out = join(OUT_DIR, "proof-bear-before-after.png");
      cv.save(out);
      console.log(`wrote ${out}`);
    }
  } finally {
    await vite.close();
  }
}

main().catch((err) => {
  console.error("[option-a-number-proof] FAILED:", err);
  process.exit(1);
});
