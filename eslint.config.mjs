import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: [
      "src/engine/stage/**/*.{ts,tsx,js,mjs}",
      "src/components/**/*.{ts,tsx,js,mjs}",
      "src/app/**/*.{ts,tsx,js,mjs}",
    ],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "three",
              message:
                "OA-1: Three.js is strictly banned from runtime stage, components, and app routes (PixiJS v8 Option A runtime only).",
            },
          ],
          patterns: [
            {
              group: ["three/*"],
              message:
                "OA-1: Three.js is strictly banned from runtime stage, components, and app routes (PixiJS v8 Option A runtime only).",
            },
          ],
        },
      ],
    },
  },
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "coverage/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
