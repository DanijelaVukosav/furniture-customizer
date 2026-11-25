import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const alias = { "@": fileURLToPath(new URL("./src", import.meta.url)) };

/**
 * Two projects, deliberately split.
 *
 * `math` covers src/lib/print-transform, which by Boundary 1 has no three, no react and no
 * DOM. It therefore needs no browser environment and runs in well under a second, which is
 * what makes it usable as a watch-mode feedback loop while deriving the transform.
 *
 * `dom` covers everything that touches React or the document, and pays for happy-dom.
 *
 * Note: tsconfig sets "types": ["node"] (TS 6 defaults it to an empty list), so vitest
 * globals are NOT ambient -- import describe/it/expect from "vitest" explicitly.
 */
export default defineConfig({
  test: {
    projects: [
      {
        resolve: { alias },
        test: {
          name: "math",
          environment: "node",
          include: ["src/lib/**/*.test.ts"],
        },
      },
      {
        plugins: [react()],
        resolve: { alias },
        test: {
          name: "dom",
          environment: "happy-dom",
          include: ["src/{features,app,components}/**/*.test.{ts,tsx}"],
        },
      },
    ],
  },
});
