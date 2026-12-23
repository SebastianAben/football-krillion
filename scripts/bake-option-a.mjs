#!/usr/bin/env node
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer as createNetServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync, inflateSync } from "node:zlib";
import { createServer as createViteServer } from "vite";

const __dirname = fileURLToPath(new URL(".", import.meta.url));
const ROOT_DIR = resolve(__dirname, "..");
// `--out <dir>` bakes to a scratch folder (proof sheet pass) instead of the shipped atlas.
const OUT_FLAG_INDEX = process.argv.indexOf("--out");
const OUTPUT_DIR =
  OUT_FLAG_INDEX >= 0 && process.argv[OUT_FLAG_INDEX + 1]
    ? resolve(process.argv[OUT_FLAG_INDEX + 1])
    : resolve(ROOT_DIR, "public/art/sprites/option-a");
const KEEPER_SRC_PNG = resolve(ROOT_DIR, "public/art/sprites/keeper-frontview.png");

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
].filter(Boolean);

function findChromeBinary() {
  for (const candidate of CHROME_CANDIDATES) {
    try {
      readFileSync(candidate, { flag: "r" });
      return candidate;
    } catch {
      // keep searching
    }
  }
  throw new Error(
    `Could not find Chrome/Chromium binary. Checked: ${CHROME_CANDIDATES.join(", ")}`
  );
}

function getFreePort() {
  return new Promise((resolvePort, reject) => {
    const srv = createNetServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      const port = typeof addr === "object" && addr ? addr.port : 0;
      srv.close(() => resolvePort(port));
    });
  });
}

// ============================================================================
// Pure Node Deterministic PNG Decoder (keeper palette) & Encoder (RGBA output)
// ============================================================================

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makePngChunk(type, data) {
  const typeBuf = Buffer.from(type, "ascii");
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodeRgbaPng(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const rowOut = y * (stride + 1);
    raw[rowOut] = 0; // filter None (deterministic)
    rgba.copy(raw, rowOut + 1, y * stride, (y + 1) * stride);
  }
  const compressed = deflateSync(raw, { level: 9 });

  return Buffer.concat([
    sig,
    makePngChunk("IHDR", ihdr),
    makePngChunk("IDAT", compressed),
    makePngChunk("IEND", Buffer.alloc(0)),
  ]);
}

function sampleOpaqueHexesFromPng(filePath) {
  const buf = readFileSync(filePath);
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  let off = 8;
  const idats = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString("ascii", off + 4, off + 8);
    if (type === "IDAT") {
      idats.push(buf.subarray(off + 8, off + 8 + len));
    }
    off += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idats));
  const bpp = 4;
  const stride = width * bpp;
  const recon = Buffer.alloc(height * stride);
  for (let y = 0; y < height; y += 1) {
    const f = raw[y * (stride + 1)];
    const ri = y * (stride + 1) + 1;
    const ro = y * stride;
    for (let x = 0; x < stride; x += 1) {
      const v = raw[ri + x];
      const a = x >= bpp ? recon[ro + x - bpp] : 0;
      const b = y > 0 ? recon[ro - stride + x] : 0;
      const c = x >= bpp && y > 0 ? recon[ro - stride + x - bpp] : 0;
      let o = v;
      if (f === 1) o = (v + a) & 255;
      else if (f === 2) o = (v + b) & 255;
      else if (f === 3) o = (v + ((a + b) >> 1)) & 255;
      else if (f === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        o = (v + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 255;
      }
      recon[ro + x] = o;
    }
  }
  const hexes = new Set();
  for (let i = 0; i < recon.length; i += 4) {
    if (recon[i + 3] >= 128) {
      const hex = `#${recon[i].toString(16).padStart(2, "0")}${recon[i + 1]
        .toString(16)
        .padStart(2, "0")}${recon[i + 2].toString(16).padStart(2, "0")}`.toUpperCase();
      hexes.add(hex);
    }
  }
  return [...hexes].sort();
}

// ============================================================================
// Minimal CDP Client over Node 22 built-in WebSocket
// ============================================================================

async function waitForCdpTarget(debugPort, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${debugPort}/json/list`);
      if (res.ok) {
        const targets = await res.json();
        const page = targets.find((t) => t.type === "page" && t.webSocketDebuggerUrl);
        if (page) return page;
      }
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Timed out waiting for Chrome DevTools target on port ${debugPort}`);
}

class CdpClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.nextId = 1;
    this.pending = new Map();
    this.consoleErrors = [];
  }

  async connect() {
    this.ws = new WebSocket(this.wsUrl);
    await new Promise((resolveConn, rejectConn) => {
      this.ws.addEventListener("open", () => resolveConn());
      this.ws.addEventListener("error", (err) => rejectConn(err));
    });
    this.ws.addEventListener("message", (event) => {
      const msg = JSON.parse(String(event.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolveReq, rejectReq } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) {
          rejectReq(new Error(`CDP error ${msg.error.code}: ${msg.error.message}`));
        } else {
          resolveReq(msg.result);
        }
      } else if (msg.method === "Runtime.exceptionThrown") {
        const desc =
          msg.params?.exceptionDetails?.exception?.description ??
          msg.params?.exceptionDetails?.text ??
          "Unknown browser exception";
        this.consoleErrors.push(desc);
      } else if (msg.method === "Runtime.consoleAPICalled" && msg.params?.type === "error") {
        const text = (msg.params.args ?? []).map((a) => a.value ?? a.description ?? "").join(" ");
        this.consoleErrors.push(text);
      }
    });
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolveReq, rejectReq) => {
      this.pending.set(id, { resolveReq, rejectReq });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async evaluate(expression) {
    const result = await this.send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (result.exceptionDetails) {
      const msg =
        result.exceptionDetails.exception?.description ??
        result.exceptionDetails.text ??
        "Evaluation failed";
      throw new Error(`Baker page error:\n${msg}`);
    }
    return result.result?.value;
  }

  close() {
    try {
      this.ws?.close();
    } catch {
      // ignore
    }
  }
}

async function main() {
  const chromePath = findChromeBinary();
  const keeperHexes = sampleOpaqueHexesFromPng(KEEPER_SRC_PNG);
  console.log(`[bake-option-a] Sampled ${keeperHexes.length} opaque hexes from keeper-frontview.png`);

  const vitePort = await getFreePort();
  const cdpPort = await getFreePort();
  const userDataDir = mkdtempSync(join(tmpdir(), "krillion-option-a-baker-"));

  const vite = await createViteServer({
    root: ROOT_DIR,
    logLevel: "error",
    resolve: {
      alias: {
        "@": resolve(ROOT_DIR, "src"),
      },
    },
    server: {
      host: "127.0.0.1",
      port: vitePort,
      strictPort: true,
    },
  });

  let chromeProc = null;
  let cdp = null;

  try {
    await vite.listen();
    const bakerUrl = `http://127.0.0.1:${vitePort}/scripts/option-a-baker/baker.html`;
    console.log(`[bake-option-a] Vite baker server listening at ${bakerUrl}`);

    chromeProc = spawn(
      chromePath,
      [
        "--headless=new",
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-background-networking",
        "--disable-extensions",
        "--disable-sync",
        "--disable-gpu-sandbox",
        "--use-gl=angle",
        "--use-angle=swiftshader",
        "--enable-unsafe-swiftshader",
        "--enable-webgl",
        "--ignore-gpu-blocklist",
        `--user-data-dir=${userDataDir}`,
        `--remote-debugging-port=${cdpPort}`,
        "about:blank",
      ],
      { stdio: ["ignore", "pipe", "pipe"] }
    );

    const page = await waitForCdpTarget(cdpPort);
    cdp = new CdpClient(page.webSocketDebuggerUrl);
    await cdp.connect();
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Page.navigate", { url: bakerUrl });

    // Wait for window.__optionABakerReady
    const readyDeadline = Date.now() + 30000;
    let ready = false;
    while (Date.now() < readyDeadline) {
      ready = Boolean(await cdp.evaluate("window.__optionABakerReady === true"));
      if (ready) break;
      if (cdp.consoleErrors.length > 0) {
        throw new Error(`Browser console error while loading baker:\n${cdp.consoleErrors.join("\n")}`);
      }
      await new Promise((r) => setTimeout(r, 150));
    }
    if (!ready) {
      throw new Error("Timed out waiting for window.__optionABakerReady");
    }

    console.log("[bake-option-a] Running 4x supersampled Material-ID bake...");
    mkdirSync(OUTPUT_DIR, { recursive: true });
    for (const id of [13, 14, 15]) {
      if (process.env.SCENE && process.env.SCENE !== String(id)) continue;
      const result = await cdp.evaluate(`window.__bakeScene(${id}, ${JSON.stringify(keeperHexes)})`);
      if (!result) continue;
      if (result.warn.length) throw new Error(result.warn.join(", "));
      for (const kind of ["keeper", "striker"]) {
        const sheet = result[kind];
        if (!sheet) continue;
        const rgba = Buffer.from(sheet.rgba, "base64");
        const stem = join(OUTPUT_DIR, `scene${id}-${kind}`);
        writeFileSync(stem + ".png", encodeRgbaPng(sheet.w, rgba.length / (4 * sheet.w), rgba));
        writeFileSync(stem + ".json", JSON.stringify(sheet.meta) + "\n");
      }
    }
    if (process.env.SCENE) return;
    const payload = await cdp.evaluate(
      `window.__bakeOptionA(${JSON.stringify(keeperHexes)})`
    );

    if (!payload || !payload.manifest) {
      throw new Error("Baker returned empty payload");
    }

    // Verify budget constraints (OA-7 as amended by revision spec F7)
    if (payload.strikerWidth > 1408 || payload.strikerHeight > 1760) {
      throw new Error(`Striker sheet exceeds 1408x1760: ${payload.strikerWidth}x${payload.strikerHeight}`);
    }
    if (payload.bearWidth > 1408 || payload.bearHeight > 1760) {
      throw new Error(`Bear sheet exceeds 1408x1760: ${payload.bearWidth}x${payload.bearHeight}`);
    }
    if (payload.keeperWidth > 1152 || payload.keeperHeight > 1272) {
      throw new Error(`Keeper sheet exceeds 1152x1272: ${payload.keeperWidth}x${payload.keeperHeight}`);
    }

    mkdirSync(OUTPUT_DIR, { recursive: true });

    const backflipRgba = Buffer.from(payload.backflipRgbaBase64, "base64");
    const backflipWidth = payload.backflipWidth;
    const backflipHeight = backflipRgba.length / (4 * backflipWidth);
    writeFileSync(join(OUTPUT_DIR, "backflip.png"), encodeRgbaPng(backflipWidth, backflipHeight, backflipRgba));

    const passRgba = Buffer.from(payload.npcPassRgbaBase64, "base64");
    writeFileSync(join(OUTPUT_DIR, "npc-pass.png"), encodeRgbaPng(payload.npcPassWidth, passRgba.length / (4 * payload.npcPassWidth), passRgba));
    console.log("  npc-pass bboxes:", JSON.stringify(payload.npcPassBboxes));

    const shootRgba = Buffer.from(payload.npcShootRgbaBase64, "base64");
    writeFileSync(join(OUTPUT_DIR, "npc-shoot.png"), encodeRgbaPng(payload.npcShootWidth, shootRgba.length / (4 * payload.npcShootWidth), shootRgba));
    console.log("  npc-shoot bboxes:", JSON.stringify(payload.npcShootBboxes), "chest/boot b96:", JSON.stringify(payload.npcShootProbesB96));

    const smallRgba = Buffer.from(payload.strikerSmallRgbaBase64, "base64");
    writeFileSync(join(OUTPUT_DIR, "striker-small.png"), encodeRgbaPng(payload.strikerSmallWidth, smallRgba.length / (4 * payload.strikerSmallWidth), smallRgba));
    writeFileSync(join(OUTPUT_DIR, "striker-small.json"), `${JSON.stringify(payload.strikerSmallManifest)}\n`);
    console.log("  striker-small:", payload.strikerSmallManifest.heightPx, "px at", payload.strikerSmallManifest.bakePxPerM, "px/m");

    const slideRgba = Buffer.from(payload.kneeSlideRgbaBase64, "base64");
    const slideWidth = payload.kneeSlideWidth;
    writeFileSync(join(OUTPUT_DIR, "knee-slide.png"), encodeRgbaPng(slideWidth, slideRgba.length / (4 * slideWidth), slideRgba));

    const strikerRgba = Buffer.from(payload.strikerRgbaBase64, "base64");
    const bearRgba = Buffer.from(payload.bearRgbaBase64, "base64");
    const keeperRgba = Buffer.from(payload.keeperRgbaBase64, "base64");

    const strikerPng = encodeRgbaPng(payload.strikerWidth, payload.strikerHeight, strikerRgba);
    const bearPng = encodeRgbaPng(payload.bearWidth, payload.bearHeight, bearRgba);
    const keeperPng = encodeRgbaPng(payload.keeperWidth, payload.keeperHeight, keeperRgba);

    writeFileSync(join(OUTPUT_DIR, "striker-option-a-sheet.png"), strikerPng);
    writeFileSync(join(OUTPUT_DIR, "bear-option-a-sheet.png"), bearPng);
    writeFileSync(join(OUTPUT_DIR, "keeper-option-a-sheet.png"), keeperPng);
    writeFileSync(
      join(OUTPUT_DIR, "atlas-manifest.json"),
      `${JSON.stringify(payload.manifest, null, 2)}\n`,
      "utf8"
    );

    console.log("[bake-option-a] Saved Option A atlases successfully!");
    console.log(
      `  striker-option-a-sheet.png : ${payload.strikerWidth}x${payload.strikerHeight} (${strikerPng.length} bytes, ${Object.keys(payload.manifest.striker.frames).length} frames)`
    );
    console.log(
      `  bear-option-a-sheet.png    : ${payload.bearWidth}x${payload.bearHeight} (${bearPng.length} bytes, ${Object.keys(payload.manifest.bear.frames).length} frames)`
    );
    console.log(
      `  keeper-option-a-sheet.png  : ${payload.keeperWidth}x${payload.keeperHeight} (${keeperPng.length} bytes, ${Object.keys(payload.manifest.keeper.buckets).length} buckets)`
    );
    console.log("  diagnostics:", JSON.stringify(payload.diagnostics, null, 2));
  } finally {
    cdp?.close();
    if (chromeProc) {
      chromeProc.kill("SIGTERM");
    }
    await vite.close();
    try {
      rmSync(userDataDir, { recursive: true, force: true });
    } catch {
      // ignore cleanup error
    }
  }
}

main().catch((err) => {
  console.error("[bake-option-a] FAILED:", err);
  process.exit(1);
});
