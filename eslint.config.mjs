import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const OA1_THREE_MESSAGE =
  "OA-1: Three.js is strictly banned from runtime stage, components, and app routes (PixiJS v8 Option A runtime only).";
const PB05C_PROTOTYPES_MESSAGE =
  "PB05c §1.4 rule 1: production code must never import from src/prototypes/** (only the /animation-lab route may). Shared lab/production logic lives in src/engine/stage/hybrid/.";

const THREE_PATHS = [{ name: "three", message: OA1_THREE_MESSAGE }];
const THREE_PATTERNS = [{ group: ["three/*"], message: OA1_THREE_MESSAGE }];
/** Alias (`@/prototypes/...`) and relative (`../../prototypes/...`) imports. */
const PROTOTYPES_PATTERNS = [
  {
    regex: "^(@/|(\\.{1,2}/)+)(.*/)?prototypes(/|$)",
    message: PB05C_PROTOTYPES_MESSAGE,
  },
];

const SOURCE_EXT = "{ts,tsx,js,mjs}";
const ANIMATION_LAB_ROUTE = `src/app/animation-lab/**/*.${SOURCE_EXT}`;

// Flat config replaces (never merges) `no-restricted-imports` options when two blocks match the
// same file, so each block below carries the complete set of bans for the files it covers.
const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // PB05c: every production source tree outside the stage/components/app OA-1 scope.
    files: [`src/**/*.${SOURCE_EXT}`],
    ignores: [`src/prototypes/**`, ANIMATION_LAB_ROUTE],
    rules: {
      "no-restricted-imports": ["error", { patterns: PROTOTYPES_PATTERNS }],
    },
  },
  {
    // OA-1 (no Three.js) + PB05c (no prototypes) for the runtime stage, components and routes.
    files: [
      `src/engine/stage/**/*.${SOURCE_EXT}`,
      `src/components/**/*.${SOURCE_EXT}`,
      `src/app/**/*.${SOURCE_EXT}`,
    ],
    ignores: [ANIMATION_LAB_ROUTE],
    rules: {
      "no-restricted-imports": [
        "error",
        { paths: THREE_PATHS, patterns: [...THREE_PATTERNS, ...PROTOTYPES_PATTERNS] },
      ],
    },
  },
  {
    // The /animation-lab route mounts the lab, so it may import src/prototypes/**; OA-1 still applies.
    files: [ANIMATION_LAB_ROUTE],
    rules: {
      "no-restricted-imports": ["error", { paths: THREE_PATHS, patterns: THREE_PATTERNS }],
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
