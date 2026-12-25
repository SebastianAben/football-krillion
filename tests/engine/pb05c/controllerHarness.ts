/** Real controller, director and sprites. Only the GPU, ticker, asset fetches and canvas I/O are stubbed. */
import { vi } from "vitest";
import { PixelBuffer } from "@/engine/stage/pixelArtFactory";
import type { LoadedOptionAAtlasSources } from "@/engine/stage/optionAAtlas";
import type { StadiumStageController } from "@/engine/stage/stadiumStageController";
import { decodeShippedRgbaPng } from "../decodeTestPng";

export const pixi = { tick: vi.fn() };
const mascotSheets = new Map<string, PixelBuffer>();
const loaders = vi.hoisted(() => ({ art: vi.fn(), optionA: vi.fn() }));

vi.mock("pixi.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("pixi.js")>();
  return {
    ...actual,
    Application: class {
      readonly stage = new actual.Container();
      readonly canvas = document.createElement("canvas");
      renderer: { name: string; resize: () => void; render: () => void; background: { color: number } } | undefined;
      readonly ticker = {
        started: false,
        maxFPS: 60,
        start: () => { this.ticker.started = true; },
        stop: () => { this.ticker.started = false; },
        add: (tick: typeof pixi.tick) => { pixi.tick.mockImplementation(tick); },
        remove: vi.fn(),
      };
      async init() {
        this.renderer = { name: "webgl", resize() {}, render() {}, background: { color: 0 } };
      }
      render() {}
      destroy(options: { removeView: boolean }, stageOptions: { children: boolean }) {
        if (options.removeView) this.canvas.remove();
        this.stage.destroy(stageOptions);
      }
    },
  };
});

vi.mock("@/engine/stage/pixelArtFactory", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/engine/stage/pixelArtFactory")>(),
  loadRealStageArtSources: loaders.art,
}));

vi.mock("@/engine/stage/optionAAtlas", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/engine/stage/optionAAtlas")>(),
  loadOptionAAtlasSources: loaders.optionA,
  // The mascot sheets, read from public/ like the browser does.
  loadImageToPixelBufferRaw: async (src: string) => {
    let sheet = mascotSheets.get(src);
    if (!sheet) {
      const png = decodeShippedRgbaPng("public" + src);
      mascotSheets.set(src, sheet = new PixelBuffer(png.width, png.height, png.data));
    }
    return sheet;
  },
}));

export function bootMocks(sources: LoadedOptionAAtlasSources) {
  loaders.art.mockResolvedValue({});
  loaders.optionA.mockResolvedValue(sources);
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation((() => ({
    createImageData: (width: number, height: number) => ({ data: new Uint8ClampedArray(width * height * 4) }),
    putImageData() {},
    drawImage() {},
    imageSmoothingEnabled: false,
  })) as unknown as HTMLCanvasElement["getContext"]);
}

/** A clip waits for the head of a newly equipped mascot. */
export const headReady = (stage: StadiumStageController) =>
  vi.waitFor(() => { if (stage["skinArtLoading"]) throw new Error("head still loading"); }, { interval: 1, timeout: 5000 });
