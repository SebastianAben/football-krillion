#!/usr/bin/env node
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer as createNetServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer as createViteServer } from "vite";
import { keepNumbersClear } from "./option-a-baker/keepNumbersClear.mjs";
import { decodeRgbaPng, encodeRgbaPng } from "./option-a-baker/png.mjs";

const __dirname = fileURLToPath(new URL(".", import.meta.url));
const ROOT_DIR = resolve(__dirname, "..");
// `--out <dir>` bakes to a scratch folder (proof sheet pass) instead of the shipped atlas.
const OUT_FLAG_INDEX = process.argv.indexOf("--out");
// `--head <head>` bakes only that skin's head, into `option-a/<head>/`, with its celebration poses.
// `--signature <skin>` bakes only the celebration poses (also for `playmaker` and `bear`).
const HEAD_FLAG_INDEX = process.argv.indexOf("--head");
const MASCOT_HEAD = HEAD_FLAG_INDEX >= 0 ? process.argv[HEAD_FLAG_INDEX + 1] : null;
const SIGNATURE_FLAG_INDEX = process.argv.indexOf("--signature");
const SIGNATURE = SIGNATURE_FLAG_INDEX >= 0 ? process.argv[SIGNATURE_FLAG_INDEX + 1] : MASCOT_HEAD;
const OUTPUT_DIR =
  OUT_FLAG_INDEX >= 0 && process.argv[OUT_FLAG_INDEX + 1]
    ? resolve(process.argv[OUT_FLAG_INDEX + 1])
    : resolve(ROOT_DIR, "public/art/sprites/option-a", SIGNATURE ?? "");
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
// Keeper palette
// ============================================================================

function sampleOpaqueHexesFromPng(filePath) {
  const { rgba: recon } = decodeRgbaPng(filePath);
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
    if (SIGNATURE) {
      const bake = await cdp.evaluate(`window.__bakeSignature(${JSON.stringify(SIGNATURE)})`);
      if (bake?.warn.length) throw new Error(bake.warn.join(", "));
      if (bake) {
        const rgba = Buffer.from(bake.rgba, "base64");
        writeFileSync(join(OUTPUT_DIR, "signature.png"), encodeRgbaPng(bake.w, rgba.length / (4 * bake.w), rgba));
        writeFileSync(join(OUTPUT_DIR, "signature.json"), JSON.stringify(bake.meta) + "\n");
        console.log(`[bake-option-a] Saved the ${SIGNATURE} celebration to ${OUTPUT_DIR}`);
      }
      if (!MASCOT_HEAD) return;
    }
    if (MASCOT_HEAD) {
      // PB06: only this head's striker sheets, in the layout (and with the metadata) of the shipped ones.
      const { sheets, frames } = await cdp.evaluate(`window.__bakeMascot(${JSON.stringify(MASCOT_HEAD)})`);
      for (const id of [13, 14, 15]) {
        const scene = await cdp.evaluate(`window.__bakeScene(${id}, ${JSON.stringify(keeperHexes)}, ${JSON.stringify(MASCOT_HEAD)})`);
        if (scene.warn.length) throw new Error(scene.warn.join(", "));
        sheets[`scene${id}-striker`] = scene.striker;
      }
      for (const [name, sheet] of Object.entries(sheets)) {
        const rgba = Buffer.from(sheet.rgba, "base64");
        writeFileSync(join(OUTPUT_DIR, `${name}.png`), encodeRgbaPng(sheet.w, rgba.length / (4 * sheet.w), rgba));
      }
      keepNumbersClear(OUTPUT_DIR, resolve(ROOT_DIR, "public/art/sprites/option-a"));
      if (process.env.MASCOT_FRAMES) writeFileSync(process.env.MASCOT_FRAMES, JSON.stringify(frames));
      console.log(`[bake-option-a] Saved ${Object.keys(sheets).length} ${MASCOT_HEAD} sheets to ${OUTPUT_DIR}`);
      return;
    }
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
