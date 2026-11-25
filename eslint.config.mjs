import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

/**
 * Two boundaries from docs/architecture.md are enforced here rather than by folder
 * convention, because unenforced conventions rot in about six weeks and then the
 * extraction they were protecting costs a week instead of an hour.
 */

const CONFIGURATOR_BOUNDARY =
  'Import from "@/features/configurator" only — its index.ts is the single legal entry ' +
  "point (docs/architecture.md, Boundary 2). Deep imports are what make the configurator " +
  "impossible to extract into a package later.";

const PURE_MATH_BOUNDARY =
  "src/lib/print-transform must stay free of three, react and the DOM (docs/architecture.md, " +
  "Boundary 1). Four consumers share it — the WebGL texture, the 2D editor, the 2D fallback " +
  "and the Phase-4 sharp print renderer — and the server one cannot import a browser module. " +
  "Keep this directory pure functions over numbers.";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,

  // Type-aware linting. This is the whole reason typescript is pinned to 6.0.3:
  // typescript-eslint@8 peers "typescript >=4.8.4 <6.1.0", so TS 7 would silently
  // disable these rules rather than fail.
  {
    files: ["src/**/*.{ts,tsx}", "tests/**/*.ts"],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      "@typescript-eslint/no-floating-promises": "error",
      "@typescript-eslint/no-misused-promises": "error",
    },
  },

  // BOUNDARY 2 — the configurator has exactly one legal import path.
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/features/configurator/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: [
                "@/features/configurator/*",
                "@/features/configurator/*/**",
                "**/features/configurator/*",
              ],
              message: CONFIGURATOR_BOUNDARY,
            },
          ],
        },
      ],
    },
  },

  // BOUNDARY 1 — print-transform imports nothing.
  {
    files: ["src/lib/print-transform/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: [
                "three",
                "three/*",
                "@react-three/*",
                "react",
                "react-dom",
                "react/*",
                "next",
                "next/*",
                "zustand",
                "@use-gesture/*",
                "@/features/*",
                "@/app/*",
              ],
              message: PURE_MATH_BOUNDARY,
            },
          ],
        },
      ],
      "no-restricted-globals": [
        "error",
        { name: "window", message: PURE_MATH_BOUNDARY },
        { name: "document", message: PURE_MATH_BOUNDARY },
        { name: "navigator", message: PURE_MATH_BOUNDARY },
        { name: "localStorage", message: PURE_MATH_BOUNDARY },
        { name: "sessionStorage", message: PURE_MATH_BOUNDARY },
        { name: "Image", message: PURE_MATH_BOUNDARY },
        { name: "OffscreenCanvas", message: PURE_MATH_BOUNDARY },
        { name: "createImageBitmap", message: PURE_MATH_BOUNDARY },
      ],
    },
  },

  // react-hooks/immutability (a React Compiler rule) forbids mutating values captured
  // from render. Imperative mutation of three.js objects is precisely the architecture
  // here: writing texture.matrix from a store subscription is what keeps a drag at 60 fps
  // with ZERO React re-renders of the 3D subtree. three.js objects are not React state and
  // the compiler cannot know that, so the rule is off for this directory only.
  {
    files: ["src/features/configurator/preview3d/**/*.tsx"],
    rules: { "react-hooks/immutability": "off" },
  },

  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "coverage/**",
    "playwright-report/**",
    "test-results/**",
  ]),
]);

export default eslintConfig;
