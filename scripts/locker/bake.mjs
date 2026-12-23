// Run from repository root. PLAYWRIGHT_PATH can point to an existing external Playwright installation.
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
import { createServer } from "vite";
mkdirSync("public/art/locker", { recursive: true });
const { chromium } = createRequire(import.meta.url)(
  process.env.PLAYWRIGHT_PATH || "playwright",
);
const v = await createServer({
  configFile: false,
  plugins: [
    {
      name: "locker-bake",
      enforce: "pre",
      transform(code, id) {
        if (id.endsWith("/option-a-baker/baker.ts"))
          return (
            code +
            "\nexport {OptionABakerSession, downsampleGbufByMode, resolveIdGridToPixelBuffer}"
          );
      },
    },
  ],
  resolve: { alias: { "@": process.cwd() + "/src" } },
  server: { host: "127.0.0.1", port: 5391, watch: null, hmr: false },
});
await v.listen();
let b;
try {
  b = await chromium.launch({
    channel: "chrome",
    args: [
      "--use-gl=angle",
      "--use-angle=swiftshader",
      "--enable-unsafe-swiftshader",
    ],
  });
  const p = await b.newPage();
  await p.goto(
    v.resolvedUrls.local[0] + "art/stadiums/matchday-backview-backdrop.png",
  );
  const { png, frames } = await p.evaluate(async () =>
    (await import("/scripts/locker/poses.mjs")).bake(),
  );
  writeFileSync(
    "public/art/locker/seated.png",
    Buffer.from(png.split(",")[1], "base64"),
  );
  writeFileSync(
    "public/art/locker/frames.json",
    JSON.stringify(frames, null, 2) + "\n",
  );
} finally {
  await b?.close();
  await v.close();
}
