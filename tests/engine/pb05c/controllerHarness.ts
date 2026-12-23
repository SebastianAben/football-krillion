/** Real controller, director and sprites. Only the GPU, ticker, asset fetches and canvas I/O are stubbed. */
import { vi } from "vitest";
import type { LoadedOptionAAtlasSources } from "@/engine/stage/optionAAtlas";

export const pixi = { tick: vi.fn() };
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
